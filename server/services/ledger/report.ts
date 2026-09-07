import type { Member } from '@/domain/types';
import type { CloseRow, LedgerClose, FxRate } from '@/domain/ledger';
import { billingPeriod, billingToday } from '@/domain/billing';
import { all, first } from '@/server/db';
import { ensure } from '@/domain/validation';
import { ledgerAccess } from './access';
// Period is validated before being interpolated. A single SELECT also serves the
// close INSERT, so the snapshot and lock are taken in one database operation.
export function closeRowsSql(raw: string) {
  const p = "'" + billingPeriod(raw) + "'",
    sum = (table: string, where: string, amount = 'amount') =>
      `coalesce((SELECT sum(${amount}) FROM ${table} WHERE ${where}),0)`,
    i = (dir: string) =>
      sum(
        'invoices',
        `status='issued' AND currency=c.currency AND period=${p} AND direction='${dir}'`,
        'total',
      ),
    v = (kind: string) =>
      sum(
        'ledger_vouchers',
        `currency=c.currency AND period=${p} AND partnerKind='${kind}'`,
        `CASE WHEN direction='${kind === 'merchant' ? 'receivable' : 'payable'}' THEN amount ELSE -amount END`,
      ),
    cash = (dir: string) =>
      sum(
        'payments p JOIN invoices i ON i.id=p.invoiceId',
        `p.status='confirmed' AND i.currency=c.currency AND i.direction='${dir}' AND substr(datetime(p.confirmedAt,'+9 hours'),1,7)=${p}`,
        'p.amount',
      ) +
      '+' +
      sum(
        'ledger_settlements s JOIN ledger_vouchers v ON v.id=s.voucherId',
        `s.kind='cash' AND v.currency=c.currency AND v.direction='${dir}' AND s.period=${p}`,
        's.amount',
      ) +
      '+' +
      sum(
        'adjustment_payments p JOIN weight_adjustments a ON a.id=p.adjustmentId',
        `a.currency=c.currency AND a.amount${dir === 'receivable' ? '>' : '<'}0 AND substr(datetime(p.createdAt,'+9 hours'),1,7)=${p}`,
        'p.amount',
      ),
    balance = (dir: string) =>
      sum(
        'invoices',
        `currency=c.currency AND status='issued' AND direction='${dir}'`,
        'total-paid',
      ) +
      '+' +
      sum(
        'ledger_vouchers',
        `currency=c.currency AND direction='${dir}'`,
        'amount-settled',
      ) +
      '+' +
      sum(
        'weight_adjustments',
        `currency=c.currency AND amount${dir === 'receivable' ? '>' : '<'}0`,
        'abs(amount)-settled',
      );
  return `WITH c(currency) AS(VALUES('KRW'),('CNY'),('USD'),('VND')) SELECT c.currency,
 ${i('receivable')}+${v('merchant')}+${sum('weight_adjustments', `currency=c.currency AND period=${p}`)} revenue,
 ${i('payable')}+${v('driver')}+${sum('cost_entries', `currency=c.currency AND status='posted' AND period=${p}`)} purchase,
 ${cash('receivable')} collected,
 ${cash('payable')}+${sum('cost_payments p JOIN cost_entries e ON e.id=p.costId', `e.currency=c.currency AND substr(datetime(p.createdAt,'+9 hours'),1,7)=${p}`, 'p.amount')} disbursed,
 ${balance('receivable')} receivable,
 ${balance('payable')}+${sum('cost_entries', `currency=c.currency AND status='posted'`, 'amount-paid')} payable FROM c`;
}
export async function ledgerReport(m: Member, p: URLSearchParams) {
  ledgerAccess(m);
  ensure(
    m.role === 'admin',
    '관리자만 전체 마감 자료를 조회할 수 있습니다.',
    403,
  );
  const period = billingPeriod(p.get('period') || billingToday().slice(0, 7)),
    closed = await first<LedgerClose>(
      'SELECT * FROM ledger_closes WHERE period=?',
      period,
    ),
    saved = closed
      ? (JSON.parse(closed.snapshot) as { rows: CloseRow[]; rates: FxRate[] })
      : null;
  return {
    period,
    closed,
    rows: saved?.rows || (await all<CloseRow>(closeRowsSql(period))),
    rates:
      saved?.rates ||
      (await all<FxRate>(
        'SELECT * FROM ledger_fx WHERE period=? ORDER BY fromCurrency,toCurrency',
        period,
      )),
    closes: await all<LedgerClose>(
      'SELECT period,id,reportCurrency,reason,actorName,createdAt FROM ledger_closes ORDER BY period DESC LIMIT 60',
    ),
  };
}
