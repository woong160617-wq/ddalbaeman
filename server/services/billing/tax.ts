import * as XLSX from 'xlsx';
import type { Member } from '@/domain/types';
import { financialAccess } from '@/domain/staff';
import { regimes, taxWindow, balanceDue, type Regime } from '@/domain/tax';
import { ensure, text } from '@/domain/validation';
import { parseCurrency, majorAmount, toMinorUnits } from '@/domain/money';
import { all } from '@/server/db';
import { sheet, writeWorkbook } from '../packing/workbook';
import { digest, workbookResponse } from '../packing/files';
type Source = {
  kind: string;
  id: string;
  number: string;
  revision: string;
  partnerId: string;
  partnerName: string;
  period: string;
  total: number;
  direction: string;
  status: string;
  parent: string;
  lineTotal: number;
  closed: string;
  memo: string;
  lineCount: number;
};
export async function taxFile(m: Member, d: Record<string, unknown>) {
  ensure(
    m.role === 'admin' && financialAccess(m),
    '담당 업무 권한이 없습니다.',
    403,
  );
  const regime = text(d.regime, '신고 유형', 15) as Regime,
    month = text(d.period, '정산월', 7),
    monthly = d.mode === 'invoice',
    partner = monthly ? text(d.partnerId, '정산 거래처') : '',
    currency = parseCurrency(d.currency);
  ensure(monthly || d.mode === 'return', '신고 유형을 확인하세요.');
  const w = taxWindow(month, regime, monthly),
    unit = regimes[regime].unit;
  const values = [currency, w.periods[0], w.periods.at(-1)!, partner, partner];
  // Do not use current order prices or cash collected to reconstruct a closed statement.
  const rows = await all<Source>(
    `SELECT a.*,coalesce(l.id,'') closed FROM (
 SELECT 'statement' kind,i.id,i.number,i.lastMutation revision,i.partnerId,i.partnerName,i.period,i.total,i.direction,i.status,'' parent,
 (SELECT coalesce(sum(b.amount),0) FROM invoice_lines b WHERE b.invoiceId=i.id AND b.activeKey IS NOT NULL) lineTotal,i.memo,
 (SELECT count(*) FROM invoice_lines b WHERE b.invoiceId=i.id AND b.activeKey IS NOT NULL) lineCount
 FROM invoices i WHERE i.currency=? AND i.period BETWEEN ? AND ? AND (?='' OR i.partnerId=?) AND i.direction='receivable'
 UNION ALL
 SELECT v.kind,v.id,v.number,v.revision,v.partnerId,v.partnerName,v.period,v.amount,v.direction,'review' status,v.invoiceId,0,v.reason,0
 FROM ledger_vouchers v WHERE v.currency=? AND v.period BETWEEN ? AND ? AND (?='' OR v.partnerId=?) AND v.partnerKind='merchant'
 ) a LEFT JOIN ledger_closes l ON l.period=a.period ORDER BY a.period,a.partnerId,a.number LIMIT 20001`,
    ...values,
    ...values,
  );
  ensure(rows.length <= 20000, '범위를 줄여 주세요.', 413);
  const current = rows.filter((r) => r.status === 'issued');
  ensure(!monthly || current.length > 0, '발행된 매출 명세가 없습니다.', 409);
  const groups = new Map<
    string,
    { r: Source; amount: number; count: number }
  >();
  let sum = 0;
  for (const r of current) {
    ensure(
      r.total === r.lineTotal &&
        r.lineCount > 0 &&
        Number.isSafeInteger(sum + r.total),
      '정산 합계가 맞지 않습니다.',
      409,
    );
    const k = JSON.stringify([r.partnerId, r.period]),
      g = groups.get(k) || { r, count: 0, amount: 0 };
    g.count++;
    g.amount += r.total;
    groups.set(k, g);
    sum += r.total;
  }
  const wb = XLSX.utils.book_new(),
    str = (k: string) => text(d[k] ?? '', k, 160, false);
  function value(k: string) {
    const raw = str(k);
    if (!raw) return null;
    ensure(/^\d+(?:\.\d{1,2})?$/.test(raw), '세액을 확인하세요.');
    return toMinorUnits(Number(raw), unit);
  }
  const money = (n: number | null) => (n === null ? '' : majorAmount(n, unit));
  const output = value('tax'),
    credit = value('credit'),
    prepaid = value('prepaid'),
    base = value('taxable');
  const due =
    !monthly && output !== null && credit !== null && prepaid !== null
      ? balanceDue(output, credit, prepaid)
      : null;
  const hash = await digest(
    JSON.stringify({ regime, mode: d.mode, partner, currency, rows }),
  );
  const kr = regime.startsWith('KR'),
    cn = regime.startsWith('CN');
  const title = monthly
    ? kr
      ? '전자세금계산서 발행 준비'
      : cn
        ? '数电发票开票核对'
        : 'Sales invoice review'
    : kr
      ? '부가가치세 납부 검토'
      : cn
        ? '增值税申报核对'
        : 'Sales and use tax review';
  const flags = [
    'REVIEW ONLY · No filing, payment or issuance',
    'Verify supply dates, jurisdiction, exemptions, local FX and adjustments',
  ];
  if (!rows.length)
    flags.push(
      'No records in this currency. Verify missing periods and zero filing requirements.',
    );
  if (w.periods.some((p) => !rows.some((r) => r.period === p && r.closed)))
    flags.push('Open month or missing records');
  if (rows.some((r) => r.status === 'review'))
    flags.push('Adjustments / refunds excluded. Reconcile separately.');
  if (currency !== unit)
    flags.push(
      'Different settlement currency. Verify FX date, rate and source.',
    );
  if (
    monthly &&
    (!str('sellerId') || !str('buyerId') || !str('supply') || !str('seller'))
  )
    flags.push('Check party IDs, names and supply date');
  if (base === null || output === null || (!monthly && due === null))
    flags.push('Incomplete tax inputs. Blank does not mean zero.');
  if (
    monthly &&
    currency === unit &&
    base !== null &&
    output !== null &&
    base !== sum &&
    base + output !== sum
  )
    flags.push('Reconcile tax base, exemptions and statement amount');
  const taxRows = monthly
    ? [
        [
          kr ? '공급자' : cn ? '销售方' : 'Seller',
          str('seller'),
          str('sellerId'),
        ],
        [
          kr ? '공급받는 자' : cn ? '购买方' : 'Customer',
          current[0].partnerName,
          str('buyerId'),
        ],
        ['Supply date / 공급일 / 业务日期', str('supply')],
        ['Service / 품목 / 项目', str('service')],
        ['Specification / 规格型号', ''],
        ['Qty / Unit / Price', ''],
        ['Rate / 税率 / 세율', str('rate')],
        ['Tax basis / 비고 / 备注', str('note')],
        ['Issuer / 개설자 / 开票人', ''],
        ['Prior issue no. / 승인번호 / 发票号码', str('external')],
        [
          'Base + tax (review)',
          base !== null && output !== null ? money(base + output) : '',
          unit,
        ],
      ]
    : [
        ['Confirmed credits', money(credit), unit],
        ['Prepayments', money(prepaid), unit],
        ['Difference to review', money(due), unit],
        ['Official return / payment reference', str('external')],
        ['Notes', str('note')],
      ];
  sheet(
    wb,
    'Review',
    [
      [title, 'DRAFT · 초안 · 草稿', regime],
      ['Period by settlement month', w.from, w.through],
      [
        monthly
          ? 'Monthly aggregate target, if eligible'
          : 'Base deadline, verify holidays',
        w.due || 'Check locally',
      ],
      ['Source version', hash],
      ['Settlement subtotal', majorAmount(sum, currency), currency],
      ['Taxable amount · confirmed', money(base), unit],
      ['Tax · confirmed', money(output), unit],
      ...taxRows,
      ...flags.map((s) => ['Check', s]),
      ['Official guidance', regimes[regime].link],
    ],
    [44, 100, 34],
  );
  sheet(
    wb,
    'Monthly',
    [
      [
        'Month',
        'Customer',
        'Partner ID',
        'Issued',
        'Currency',
        'Amount',
        'Close ID',
      ],
      ...Array.from(groups.values(), (g) => [
        g.r.period,
        g.r.partnerName,
        g.r.partnerId,
        g.count,
        currency,
        majorAmount(g.amount, currency),
        g.r.closed,
      ]),
    ],
    [15, 35, 42, 15, 15, 24, 42],
    true,
  );
  sheet(
    wb,
    'Sources',
    [
      [
        'Period',
        'Partner',
        'Type',
        'Number',
        'State',
        'Direction',
        'Currency',
        'Amount',
        'Included',
        'Original ID',
        'Source ID',
        'Revision',
        'Reason',
      ],
      ...rows.map((r) => [
        r.period,
        r.partnerName,
        r.kind,
        r.number,
        r.status,
        r.direction,
        currency,
        majorAmount(r.total, currency),
        r.status === 'issued' ? 'Y' : 'N',
        r.parent,
        r.id,
        r.revision,
        r.memo,
      ]),
    ],
    [16, 30, 18, 24, 14, 17, 12, 20, 14, 42, 42, 42, 40],
    true,
  );
  return workbookResponse(
    writeWorkbook(wb) as BodyInit,
    'review-' +
      regime +
      '-' +
      w.periods[0] +
      '-' +
      currency +
      '-' +
      hash.slice(0, 10) +
      '.xlsx',
  );
}
