import type { Member } from '@/domain/types';
import type { Invoice, BillingMode, FinanceRow } from '@/domain/billing';
import {
  billingMode,
  billingPeriod,
  billingToday,
  direction,
} from '@/domain/billing';
import { parseCurrency } from '@/domain/money';
import { ensure } from '@/domain/validation';
import { all, first } from '@/server/db';
import { admin } from '@/server/auth';
import { includeAdjustmentFinance } from '../remeasurements/finance';
import { includeSupplierFinance } from '../costs/finance';
import { includeLedgerFinance } from '../ledger/finance';

export async function listBilling(member: Member, params: URLSearchParams) {
  const period = billingPeriod(
    params.get('period') || billingToday().slice(0, 7),
  );
  const conditions = ['period=?'],
    values: unknown[] = [period];
  if (member.role !== 'admin') {
    conditions.push('partnerId=?', 'direction=?');
    values.push(
      member.partnerId,
      member.role === 'merchant' ? 'receivable' : 'payable',
    );
  } else if (params.get('partnerId')) {
    conditions.push('partnerId=?');
    values.push(params.get('partnerId'));
  }
  if (params.get('direction')) {
    conditions.push('direction=?');
    values.push(direction(params.get('direction')));
  }
  if (params.get('mode') && params.get('mode') !== 'all') {
    conditions.push('mode=?');
    values.push(billingMode(params.get('mode')));
  }
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 100000,
    '페이지를 확인하세요.',
  );
  const where = conditions.join(' AND '),
    partnerId =
      member.role === 'admin' ? params.get('partnerId') : member.partnerId;
  const [invoices, count, preference] = await Promise.all([
    all<Invoice>(
      `SELECT * FROM invoices WHERE ${where} ORDER BY createdAt DESC,id DESC LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM invoices WHERE ${where}`,
      ...values,
    ),
    partnerId
      ? first<{ mode: BillingMode }>(
          'SELECT mode FROM billing_preferences WHERE partnerId=?',
          partnerId,
        )
      : null,
  ]);
  return {
    invoices,
    totalCount: count?.n || 0,
    preference: preference?.mode || 'per_order',
  };
}
export async function billingCandidates(
  member: Member,
  params: URLSearchParams,
) {
  admin(member);
  const kind = direction(params.get('direction')),
    currency = parseCurrency(params.get('currency')),
    partnerId = params.get('partnerId');
  ensure(partnerId, '거래처를 선택하세요.');
  const period = billingPeriod(params.get('period')),
    search = (params.get('q') || '').trim().slice(0, 100);
  const mode = await first<{ mode: BillingMode }>(
    'SELECT mode FROM billing_preferences WHERE partnerId=?',
    partnerId,
  );
  const orders = await all(
    `SELECT o.id,o.reference,CASE WHEN ?='payable' THEN b.driverAmount ELSE o.fee END fee,o.currency,COALESCE((SELECT billingDeadline FROM order_routes WHERE orderId=o.id),o.deadline) deadline,o.status,b.flightId,b.code flightCode FROM orders o LEFT JOIN order_flights b ON b.orderId=o.id WHERE o.${kind === 'receivable' ? 'merchantId' : 'driverId'}=? AND o.currency=? AND o.status!='cancelled' AND substr(datetime(COALESCE((SELECT billingDeadline FROM order_routes WHERE orderId=o.id),o.deadline),'+9 hours'),1,7)=? AND instr(o.reference,?)>0 AND NOT EXISTS(SELECT 1 FROM invoice_lines l WHERE l.activeKey=o.id||':'||?) ORDER BY COALESCE((SELECT billingDeadline FROM order_routes WHERE orderId=o.id),o.deadline) LIMIT 101`,
    kind,
    partnerId,
    currency,
    period,
    search,
    kind,
  );
  return {
    orders: orders.slice(0, 100),
    hasMore: orders.length > 100,
    preference: mode?.mode || 'per_order',
  };
}
export async function financeReport(member: Member, params: URLSearchParams) {
  admin(member);
  const period = billingPeriod(
      params.get('period') || billingToday().slice(0, 7),
    ),
    today = billingToday();
  // Aggregate across the complete ledger, independent of the workspace's recent-order limit.
  const rows = await all<FinanceRow>(
    `WITH c(currency) AS (VALUES ('KRW'),('CNY'),('USD'),('VND')) SELECT c.currency,
    COALESCE((SELECT SUM(total) FROM invoices WHERE status='issued' AND currency=c.currency AND period=? AND direction='receivable'),0) revenue,
    COALESCE((SELECT SUM(total) FROM invoices WHERE status='issued' AND currency=c.currency AND period=? AND direction='payable'),0) purchase,
    COALESCE((SELECT SUM(p.amount) FROM payments p JOIN invoices i ON i.id=p.invoiceId WHERE p.status='confirmed' AND i.currency=c.currency AND i.direction='receivable' AND substr(datetime(p.confirmedAt,'+9 hours'),1,7)=?),0) collected,
    COALESCE((SELECT SUM(p.amount) FROM payments p JOIN invoices i ON i.id=p.invoiceId WHERE p.status='confirmed' AND i.currency=c.currency AND i.direction='payable' AND substr(datetime(p.confirmedAt,'+9 hours'),1,7)=?),0) disbursed,
    COALESCE((SELECT SUM(total-paid) FROM invoices WHERE status='issued' AND currency=c.currency AND direction='receivable'),0) receivable,
    COALESCE((SELECT SUM(total-paid) FROM invoices WHERE status='issued' AND currency=c.currency AND direction='payable'),0) payable,
    COALESCE((SELECT SUM(total-paid) FROM invoices WHERE status='issued' AND currency=c.currency AND direction='receivable' AND dueDate<?),0) overdueReceivable,
    COALESCE((SELECT SUM(total-paid) FROM invoices WHERE status='issued' AND currency=c.currency AND direction='payable' AND dueDate<?),0) overduePayable
    FROM c`,
    period,
    period,
    period,
    period,
    today,
    today,
  );
  const trend = await all<{
    period: string;
    currency: FinanceRow['currency'];
    revenue: number;
    purchase: number;
  }>(
    `SELECT period,currency,SUM(CASE WHEN direction='receivable' THEN total ELSE 0 END) revenue,SUM(CASE WHEN direction='payable' THEN total ELSE 0 END) purchase FROM invoices WHERE status='issued' AND period BETWEEN strftime('%Y-%m',?||'-01','-5 months') AND ? GROUP BY period,currency ORDER BY period`,
    period,
    period,
  );
  return {
    period,
    today,
    ...(await includeLedgerFinance(period,await includeSupplierFinance(
      period,
      await includeAdjustmentFinance(period, rows, trend),
    ))),
  };
}
