import type { Order } from '../types';
import type { PackingDocument } from '../packing/types';
import type { CustomsInput, CustomsParty, CustomsValue } from './types';
import { airIncoterms } from './types';
import { ensure, text, number } from '../validation';
import { parseCurrency, toMinorUnits, type Currency } from '../money';
import { billingDate, billingToday } from '../billing';
const blankParty = (): CustomsParty => ({
  name: '',
  address: '',
  phone: '',
  country: '',
  postalCode: '',
  taxId: '',
});
export function newCustomsInput(
  order: Order,
  packing: PackingDocument,
): CustomsInput {
  const trade = packing.trade;
  return {
    invoiceNo: trade ? trade.invoiceNo : order.reference,
    invoiceDate: trade ? trade.invoiceDate : billingToday(),
    kind: 'commercial',
    currency: trade?.currency ?? order.currency,
    exportReason: '',
    incoterm: trade?.incoterm || '',
    incotermPlace: trade?.place || '',
    paymentTerms: '',
    shipper: {
      ...blankParty(),
      country: trade?.from || '',
      name: order.merchantName,
      address: order.pickupAddress,
      phone: order.pickupPhone,
    },
    consignee: {
      ...blankParty(),
      country: trade?.to || '',
      name: order.customerName,
      address: order.customerAddress,
      phone: order.customerPhone,
    },
    importer: blankParty(),
    importerSame: true,
    freight: 0,
    insurance: 0,
    other: 0,
    declaredBy: '',
    note: '',
    values: packing.items.map((i) => ({
      line: i.line,
      unitValue: trade?.prices[i.line - 1] || '',
      origin: i.origin,
      hsCode: i.hsCode,
    })),
  };
}
function record(raw: unknown) {
  ensure(
    raw && typeof raw === 'object' && !Array.isArray(raw),
    '송장 입력 형식을 확인하세요.',
  );
  return raw as Record<string, unknown>;
}
function party(raw: unknown): CustomsParty {
  const p = record(raw);
  return {
    name: text(p.name || '', '업체·성명', 180, false),
    address: text(p.address || '', '주소', 500, false),
    phone: text(p.phone || '', '연락처', 80, false),
    country: text(p.country || '', '국가코드', 2, false).toUpperCase(),
    postalCode: text(p.postalCode || '', '우편번호', 30, false),
    taxId: text(p.taxId || '', '수출입자 식별번호', 100, false),
  };
}
export function customsInput(
  raw: unknown,
  packing: PackingDocument,
): CustomsInput {
  const d = record(raw),
    currency = parseCurrency(d.currency);
  ensure(
    ['commercial', 'proforma'].includes(String(d.kind)),
    '상업송장 또는 견적송장을 선택하세요.',
  );
  ensure(typeof d.importerSame === 'boolean', '수입자 정보를 선택하세요.');
  ensure(
    Array.isArray(d.values) && d.values.length === packing.items.length,
    '패킹의 모든 품목에 가액 정보를 입력하세요.',
  );
  const values: CustomsValue[] = d.values.map((x) => {
    const v = record(x);
    const pair: Pick<CustomsValue, 'exportCode' | 'importCode'> = {};
    for (const k of ['exportCode', 'importCode'] as const) {
      if (v[k]) {
        const code = text(v[k], 'HS', 10);
        ensure(
          /^(?:\d{6}|\d{8}|\d{10})$/.test(code),
          'HS 코드 형식을 확인하세요.',
        );
        pair[k] = code;
      }
    }
    return {
      ...pair,
      line: number(v.line, '패킹 품목번호', 1, 500, true),
      unitValue: text(v.unitValue || '', '품목 단가', 30, false),
      origin: text(v.origin || '', '원산지', 2, false).toUpperCase(),
      hsCode: text(v.hsCode || '', 'HS코드', 10, false),
    };
  });
  ensure(
    new Set(values.map((v) => v.line)).size === values.length &&
      values.every((v) => packing.items.some((i) => i.line === v.line)),
    '패킹 품목번호가 중복되거나 변경되었습니다.',
  );
  return {
    invoiceNo: text(d.invoiceNo || '', '상업송장 번호', 100, false),
    invoiceDate: text(d.invoiceDate || '', '송장 날짜', 10, false),
    kind: d.kind as CustomsInput['kind'],
    currency,
    exportReason: text(d.exportReason || '', '수출 사유', 300, false),
    incoterm: text(d.incoterm || '', '거래조건', 3, false).toUpperCase(),
    incotermPlace: text(
      d.incotermPlace || '',
      '거래조건 지정 장소',
      200,
      false,
    ),
    paymentTerms: text(d.paymentTerms || '', '대금 지급 조건', 300, false),
    shipper: party(d.shipper),
    consignee: party(d.consignee),
    importer: party(d.importer),
    importerSame: d.importerSame,
    freight: number(d.freight, '신고 운임', 0, 1e10),
    insurance: number(d.insurance, '보험료', 0, 1e10),
    other: number(d.other, '기타 비용', 0, 1e10),
    declaredBy: text(d.declaredBy || '', '작성 책임자', 180, false),
    note: text(d.note || '', '추가 설명', 1000, false),
    values: values.sort((a, b) => a.line - b.line),
  };
}
export function goodsLineTotal(
  value: string,
  quantityMilli: number,
  currency: Currency,
) {
  ensure(
    /^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/.test(value) && Number(value) > 0,
    '품목 단가는 0보다 큰 소수 6자리 이내 값이어야 합니다.',
  );
  ensure(
    Number.isSafeInteger(quantityMilli) && quantityMilli > 0,
    '패킹 수량을 확인하세요.',
  );
  const [w, f = ''] = value.split('.'),
    micros = BigInt(w + f.padEnd(6, '0')),
    denominator = BigInt(1000000000),
    n =
      micros *
      BigInt(quantityMilli) *
      BigInt(['CNY', 'USD'].includes(currency) ? 100 : 1),
    amount = Number((n + denominator / BigInt(2)) / denominator);
  ensure(
    Number.isSafeInteger(amount) && amount > 0 && amount <= 1e12,
    '품목 총가액이 통화 최소 단위 미만이거나 한도를 초과했습니다.',
  );
  return amount;
}
export function issueCustoms(input: CustomsInput, packing: PackingDocument) {
  text(input.invoiceNo, '상업송장 번호', 100);
  billingDate(input.invoiceDate);
  text(input.exportReason, '수출 사유', 300);
  text(input.paymentTerms, '대금 지급 조건', 300);
  text(input.declaredBy, '작성 책임자', 180);
  ensure(
    airIncoterms.includes(input.incoterm as (typeof airIncoterms)[number]),
    '항공·복합운송 거래조건을 선택하세요.',
  );
  text(input.incotermPlace, '거래조건 지정 장소', 200);
  for (const p of [
    input.shipper,
    input.consignee,
    ...(input.importerSame ? [] : [input.importer]),
  ]) {
    text(p.name, '수출입자 업체·성명', 180);
    text(p.address, '수출입자 주소', 500);
    text(p.phone, '수출입자 연락처', 80);
    ensure(
      /^[A-Z]{2}$/.test(p.country),
      '수출입자 국가코드 2자리를 입력하세요.',
    );
  }
  const items = packing.items.map((i) => {
      const v = input.values.find((v) => v.line === i.line)!;
      ensure(
        /^[A-Z]{2}$/.test(v.origin),
        '모든 품목의 원산지 국가코드 2자리를 입력하세요.',
      );
      ensure(
        /^(?:\d{6}|\d{8}|\d{10})$/.test(v.hsCode),
        '모든 품목의 HS코드를 6·8·10자리로 입력하세요.',
      );
      return {
        ...i,
        origin: v.origin,
        hsCode: v.hsCode,
        unitValue: v.unitValue,
        amount: goodsLineTotal(v.unitValue, i.quantityMilli, input.currency),
      };
    }),
    goodsTotal = items.reduce((a, b) => a + b.amount, 0),
    freight = toMinorUnits(input.freight, input.currency),
    insurance = toMinorUnits(input.insurance, input.currency),
    other = toMinorUnits(input.other, input.currency),
    total = goodsTotal + freight + insurance + other;
  ensure(
    Number.isSafeInteger(total) && total <= 1e14,
    '송장 총가액이 발행 범위를 초과합니다.',
  );
  return { items, goodsTotal, freight, insurance, other, total };
}
