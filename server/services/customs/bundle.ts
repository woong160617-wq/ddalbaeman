import * as XLSX from 'xlsx';
import type { Member, Order } from '@/domain/types';
import { ensure, uuid } from '@/domain/validation';
import type { CustomsInput } from '@/domain/customs/types';
import type { PackingDocument } from '@/domain/packing/types';
import { newCustomsInput, goodsLineTotal } from '@/domain/customs/validation';
import { majorAmount } from '@/domain/money';
import { candidates } from '@/domain/customs/classify';
import { all } from '@/server/db';
import { sheet, writeWorkbook } from '../packing/workbook';
import { workbookResponse } from '../packing/files';
import { intakeStamp } from './query';
type Source = Order & {
  stamp: string;
  documentJson: string;
  payload: string | null;
  packingId: string;
  master: string;
  flight: string;
  flightId: string;
  departure: string;
  arrival: string;
  departureAt: string;
  stale: number;
};
const forms = {
  CN: [
    '海关 · 单一窗口',
    '境内收发货人统一社会信用代码',
    '监管方式',
    '征免性质',
    '运输方式',
    '提运单号',
    '口岸及关区',
    '合同协议号',
    '境内货源地或目的地',
    '法定数量及单位',
    '申报要素及随附单证',
  ],
  KR: [
    'UNI-PASS',
    '통관고유부호',
    '신고 세관·과',
    '거래구분',
    '운송형태',
    'B/L · AWB',
    '적재항·도착항',
    '신고인',
    '장치장·물품소재지',
    '세번별 수량·단위',
    '요건·원산지 증빙',
  ],
  US_IN: [
    'ACE · CBP 7501 review',
    'Importer of record No.',
    'Entry type',
    'Port of entry',
    'Transport mode',
    'B/L · AWB',
    'Export date',
    'Manufacturer ID',
    'Ultimate consignee No.',
    'HTSUS units',
    'Customs value / additions / PGA',
  ],
  US_OUT: [
    'AES · EEI review',
    'USPPI ID',
    'Export information code',
    'Port of export',
    'Transport mode',
    'Transport reference',
    'Export date',
    'Ultimate consignee type',
    'Domestic / foreign',
    'Schedule B units',
    'License / exemption / ITN',
  ],
};
export async function bundle(m: Member, d: Record<string, unknown>) {
  ensure(
    m.role === 'admin' || (m.role === 'merchant' && m.partnerId),
    '담당 업무 권한이 없습니다.',
    403,
  );
  ensure(
    Array.isArray(d.picks) && d.picks.length > 0 && d.picks.length <= 100,
    '주문은 1~100건 선택하세요.',
  );
  const picks = new Map(
    d.picks.map((p: unknown) => {
      ensure(
        p &&
          typeof p === 'object' &&
          'id' in p &&
          'stamp' in p &&
          typeof p.stamp === 'string',
        '주문을 확인하세요.',
      );
      return [uuid(p.id), p.stamp] as const;
    }),
  );
  ensure(picks.size === d.picks.length, '중복 선택입니다.');
  // One SQL snapshot. Never load an earlier draft's prices onto new item rows.
  const list = await all<Source>(
    `SELECT o.*,v.packingId,v.stale,v.master,v.flightId,v.flight,v.departure,v.arrival,v.departureAt,${intakeStamp} stamp,r.documentJson,d.payload
 FROM customs_intake v JOIN orders o ON o.id=v.orderId JOIN packing_revisions r ON r.id=v.packingId
 LEFT JOIN customs_drafts d ON d.orderId=o.id AND d.packingId=v.packingId
 WHERE v.orderId IN (SELECT value FROM json_each(?)) AND (?=1 OR o.merchantId=?) ORDER BY v.master,o.merchantId,o.reference`,
    JSON.stringify([...picks.keys()]),
    m.role === 'admin' ? 1 : 0,
    m.partnerId || '',
  );
  ensure(
    list.length === picks.size &&
      list.every((r) => picks.get(r.id) === r.stamp && !r.stale),
    '선택한 주문이 변경되었습니다. 최신 초안을 다시 선택하세요.',
    409,
  );
  const wb = XLSX.utils.book_new(),
    invoice: unknown[][] = [],
    lines: unknown[][] = [],
    cartons: unknown[][] = [],
    checks: unknown[][] = [],
    parties: unknown[][] = [];
  const declarations = new Map<string, unknown[][]>();
  const groups = new Map<
    string,
    {
      key: string[];
      count: number;
      boxes: number;
      grams: number;
      amount: number;
      missing: boolean;
    }
  >();
  const first = list[0];
  for (const o of list) {
    const packing = JSON.parse(o.documentJson) as PackingDocument,
      t = packing.trade!;
    ensure(
      o.master === first.master && o.flightId === first.flightId,
      '항편과 마스터가 같은 주문을 선택하세요.',
    );
    const v: CustomsInput = o.payload
      ? JSON.parse(o.payload)
      : newCustomsInput(o, packing);
    const route = t.from + '-' + t.to,
      key = [route, o.master, o.merchantId, v.currency],
      groupKey = JSON.stringify(key);
    const group = groups.get(groupKey) || {
      key: [route, o.master, o.merchantName, o.merchantId, v.currency],
      count: 0,
      boxes: 0,
      grams: 0,
      amount: 0,
      missing: false,
    };
    const missing = new Set<string>();
    if (!o.payload)
      missing.add('Review parties, importer, terms, charges and line values');
    if (!o.master) missing.add('Transport / master reference');
    if (
      !o.payload ||
      v.shipper.country !== t.from ||
      v.consignee.country !== t.to
    )
      missing.add('Check routing countries and party addresses');
    if (!v.declaredBy) missing.add('Responsible reviewer');
    if (!v.importerSame && !v.importer.name) missing.add('Importer');
    if (v.importerSame) missing.add('Confirm consignee is importer');
    missing.add('Verify local tariff, units, permits and customs value');
    if (!v.invoiceDate || !v.invoiceNo) missing.add('Invoice ID / date');
    if (!v.incoterm || !v.incotermPlace || !v.paymentTerms || !v.exportReason)
      missing.add('Trade terms, place, payment or purpose');
    if (!t.seller || !t.sellerAddress) missing.add('Seller');
    if (v.currency !== t.currency) missing.add('Currency changed');
    const refs = [o.reference, o.merchantName, o.master];
    const importer = v.importerSame ? v.consignee : v.importer;
    for (const [role, p] of [
      ['Shipper', v.shipper],
      ['Consignee', v.consignee],
      ['Importer', importer],
    ] as const) {
      if (!p.name || !p.country || !p.address) missing.add(role);
      parties.push([
        ...refs,
        role,
        p.name,
        p.country,
        p.address,
        p.postalCode,
        p.phone,
        p.taxId,
      ]);
    }
    if (!importer.taxId) missing.add('Importer ID / applicability');
    for (const b of packing.boxes) {
      group.grams += b.grossGrams;
      cartons.push([
        ...refs,
        b.parcel,
        b.grossGrams / 1000,
        b.netGrams / 1000,
        b.lengthMm / 10,
        b.widthMm / 10,
        b.heightMm / 10,
      ]);
    }
    let subtotal = 0,
      complete = true;
    for (const i of packing.items) {
      const line = v.values.find((x) => x.line === i.line)!;
      let amount: number | null = null;
      try {
        amount = goodsLineTotal(line.unitValue, i.quantityMilli, v.currency);
        subtotal += amount;
      } catch {
        missing.add('Price #' + i.line);
        complete = false;
      }
      if (!line.origin || !/^[A-Z]{2}$/.test(line.origin))
        missing.add('Origin #' + i.line);
      if (!i.material) missing.add('Material #' + i.line);
      if (!line.exportCode || !line.importCode)
        missing.add('Classification #' + i.line);
      if (
        new Set(
          [line.exportCode, line.importCode, line.hsCode]
            .filter(Boolean)
            .map((c) => c!.slice(0, 6)),
        ).size > 1
      )
        missing.add('HS mismatch #' + i.line);
      lines.push([
        ...refs,
        i.parcel,
        i.line,
        i.sku,
        i.description,
        i.material,
        i.brand,
        i.quantityMilli / 1000,
        i.unit,
        line.origin,
        line.hsCode,
        line.unitValue,
        v.currency,
        amount === null ? '' : majorAmount(amount, v.currency),
        i.remark,
      ]);
      for (const exp of [true, false]) {
        const country = exp ? t.from : t.to,
          form =
            forms[
              (country === 'US'
                ? exp
                  ? 'US_OUT'
                  : 'US_IN'
                : country) as keyof typeof forms
            ];
        const tab = country + (exp ? ' Export' : ' Import');
        let grid = declarations.get(tab);
        if (!grid) {
          grid = [
            [
              'DRAFT · ' + form[0],
              'Vendor',
              'Master',
              'Flight',
              'From',
              'To',
              'Departure',
              'Invoice',
              'Line',
              'Box',
              'Product',
              'Material',
              'Origin',
              'Qty',
              'Unit',
              'Selected code',
              'Candidates only',
              'Currency',
              'Goods value',
              'Review party',
              'Address',
              ...form.slice(1),
            ],
          ];
          declarations.set(tab, grid);
        }
        const party = exp ? v.shipper : importer;
        grid.push([
          o.reference,
          o.merchantName,
          o.master,
          o.flight,
          o.departure || t.from,
          o.arrival || t.to,
          o.departureAt,
          v.invoiceNo,
          i.line,
          i.parcel,
          i.description,
          i.material,
          line.origin,
          i.quantityMilli / 1000,
          i.unit,
          (exp ? line.exportCode : line.importCode) || '',
          candidates(i.description, i.material, country, exp).join(' / '),
          v.currency,
          amount === null ? '' : majorAmount(amount, v.currency),
          party.name,
          party.address,
          party.taxId,
        ]);
      }
    }
    ensure(
      lines.length <= 3000 && cartons.length <= 3000,
      '3,000행 이내로 나누어 주세요.',
      413,
    );
    ensure(
      Number.isSafeInteger(subtotal) &&
        Number.isSafeInteger(group.amount + subtotal),
      '금액 한도를 확인하세요.',
    );
    group.boxes += o.boxes;
    group.count++;
    group.amount += subtotal;
    group.missing ||= !complete;
    groups.set(groupKey, group);
    invoice.push([
      ...refs,
      route,
      t.seller,
      t.sellerAddress,
      v.invoiceNo,
      v.invoiceDate,
      v.kind,
      v.incoterm,
      v.incotermPlace,
      v.paymentTerms,
      v.currency,
      complete ? majorAmount(subtotal, v.currency) : '',
      o.payload ? v.freight : '',
      o.payload ? v.insurance : '',
      o.payload ? v.other : '',
      v.exportReason,
      v.note,
    ]);
    checks.push([
      ...refs,
      'DRAFT · 검토용 · 草稿',
      Array.from(missing).join(' / '),
      o.stamp,
    ]);
  }
  const append = (name: string, rows: unknown[][]) =>
    sheet(
      wb,
      name,
      rows,
      rows[0].map((_, i) => (name === 'Review' && i === 4 ? 78 : 24)),
      true,
    );
  append('Review', [
    [
      'Reference',
      'Vendor',
      'Master',
      'No filing · verify all',
      'Check / 확인 / 核对',
      'Source version',
    ],
    ...checks,
  ]);
  append('Summary', [
    [
      'Route',
      'Master',
      'Vendor',
      'Vendor ID',
      'Currency',
      'Orders',
      'Cartons',
      'Gross kg',
      'Goods only',
    ],
    ...Array.from(groups.values(), (g) => [
      ...g.key,
      g.count,
      g.boxes,
      g.grams / 1000,
      g.missing
        ? ''
        : majorAmount(g.amount, g.key[4] as CustomsInput['currency']),
    ]),
  ]);
  const head = ['Reference', 'Vendor', 'Master'];
  append('Invoice draft', [
    [
      ...head,
      'Route',
      'Seller',
      'Seller address',
      'Invoice',
      'Date',
      'Type',
      'Terms',
      'Place',
      'Payment',
      'Currency',
      'Goods',
      'Freight',
      'Insurance',
      'Other',
      'Purpose',
      'Note',
    ],
    ...invoice,
  ]);
  append('Parties', [
    [...head, 'Role', 'Name', 'Country', 'Address', 'Postal', 'Phone', 'ID'],
    ...parties,
  ]);
  append('Invoice lines', [
    [
      ...head,
      'Carton',
      'Line',
      'SKU',
      'Description',
      'Composition',
      'Brand',
      'Qty',
      'Unit',
      'Origin',
      'Invoice HS',
      'Unit price',
      'Currency',
      'Line value',
      'Notes',
    ],
    ...lines,
  ]);
  append('Packing list', [
    [...head, 'Carton', 'Gross kg', 'Net kg', 'L cm', 'W cm', 'H cm'],
    ...cartons,
  ]);
  for (const [name, rows] of declarations) append(name, rows);
  return workbookResponse(
    writeWorkbook(wb) as BodyInit,
    'customs-review-' + Date.now() + '.xlsx',
  );
}
