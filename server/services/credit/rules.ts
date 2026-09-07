import type { Order } from '@/domain/types';
import { first, statement } from '@/server/db';
// Both live reads and INSERT guards use the same exposure definition. Posted
// invoice lines remove their orders from unbilled commitments, preventing double counting.
export const exposureSql = `coalesce((SELECT sum(o.fee) FROM orders o WHERE o.merchantId=ca.merchantId AND o.currency=ca.currency AND o.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM invoice_lines l WHERE l.activeKey=o.id||':receivable')),0)
 + coalesce((SELECT sum(i.total-i.paid) FROM invoices i WHERE i.partnerId=ca.merchantId AND i.currency=ca.currency AND i.direction='receivable' AND i.status='issued'),0)
 + coalesce((SELECT sum(a.amount-a.settled) FROM weight_adjustments a WHERE a.merchantId=ca.merchantId AND a.currency=ca.currency AND a.amount>0),0)
 + coalesce((SELECT sum(v.amount-v.settled) FROM ledger_vouchers v WHERE v.partnerId=ca.merchantId AND v.currency=ca.currency AND v.direction='receivable'),0)`;
const todaySql =
  "strftime('%Y-%m-%d','now',CASE ca.timezone WHEN 'Asia/Shanghai' THEN '+8 hours' WHEN 'Asia/Ho_Chi_Minh' THEN '+7 hours' ELSE '+9 hours' END)";
export const overdueSql = `EXISTS(SELECT 1 FROM invoices i WHERE i.partnerId=ca.merchantId AND i.currency=ca.currency AND i.direction='receivable' AND i.status='issued' AND i.total>i.paid AND i.dueDate<${todaySql}) OR EXISTS(SELECT 1 FROM weight_adjustments a JOIN invoices i ON i.id=a.invoiceId WHERE a.merchantId=ca.merchantId AND a.currency=ca.currency AND a.amount>a.settled AND a.amount>0 AND i.dueDate<${todaySql}) OR EXISTS(SELECT 1 FROM ledger_vouchers v WHERE v.partnerId=ca.merchantId AND v.currency=ca.currency AND v.direction='receivable' AND v.amount>v.settled AND v.dueDate<${todaySql})`;
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, canonical(x)]),
    );
  return v;
}
export async function creditPayload(
  d: Record<string, unknown>,
  merchantId: string,
) {
  const payload = JSON.stringify(canonical({ ...d, merchantId })),
    digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(payload),
    );
  return {
    payload,
    hash: Array.from(new Uint8Array(digest))
      .map((n) => n.toString(16).padStart(2, '0'))
      .join(''),
  };
}
export function creditGate(order: Order, hash: string) {
  const grant =
    "EXISTS(SELECT 1 FROM credit_requests r WHERE r.id=? AND r.merchantId=? AND r.currency=? AND r.amount=? AND r.payloadHash=? AND r.status='approved' AND r.expiresAt>strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
  const condition = `NOT EXISTS(SELECT 1 FROM credit_requests WHERE id=? AND payloadHash<>?) AND (${grant} OR NOT EXISTS(SELECT 1 FROM credit_accounts ca WHERE ca.merchantId=? AND ca.currency=? AND ca.enabled=1 AND ((${exposureSql})+?>ca.limitMinor OR (ca.blockOverdue=1 AND (${overdueSql})))))`;
  return {
    condition,
    values: [
      order.id,
      hash,
      order.id,
      order.merchantId,
      order.currency,
      order.fee,
      hash,
      order.merchantId,
      order.currency,
      order.fee,
    ],
  };
}
export async function creditBlocked(order: Order, hash: string) {
  const g = creditGate(order, hash);
  return !(await first(`SELECT 1 ok WHERE ${g.condition}`, ...g.values));
}
export function consumeCreditRequest(order: Order, hash: string) {
  return statement(
    "UPDATE credit_requests SET status='used',usedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND payloadHash=? AND status IN ('pending','approved','rejected') AND EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)",
    order.id,
    hash,
    order.id,
    order.lastMutation,
  );
}
export function creditDueGate(
  merchantId: string,
  currency: string,
  direction: string,
  dueDate: string,
) {
  return {
    condition: `NOT EXISTS(SELECT 1 FROM credit_accounts ca WHERE ca.merchantId=? AND ca.currency=? AND ?='receivable' AND ?>strftime('%Y-%m-%d','now',CASE ca.timezone WHEN 'Asia/Shanghai' THEN '+8 hours' WHEN 'Asia/Ho_Chi_Minh' THEN '+7 hours' ELSE '+9 hours' END,'+'||ca.dueDays||' days'))`,
    values: [merchantId, currency, direction, dueDate],
  };
}
