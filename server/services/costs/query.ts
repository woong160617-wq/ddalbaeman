import type { Member } from '@/domain/types';
import type { CostEntry, CostRun, CostAllocation } from '@/domain/costs/types';
import { admin } from '@/server/auth';
import { all, first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
import { billingPeriod, billingToday } from '@/domain/billing';
import { parseCurrency } from '@/domain/money';
export async function accessibleCost(member: Member, costId: string) {
  admin(member);
  const c = await first<CostEntry>(
    'SELECT * FROM cost_entries WHERE id=?',
    uuid(costId),
  );
  ensure(c, '원가 전표를 찾을 수 없습니다.', 404);
  return c;
}
export async function costDetail(
  member: Member,
  costId: string,
  runId?: string,
) {
  const cost = await accessibleCost(member, costId);
  const run = await first<CostRun>(
    'SELECT * FROM cost_runs WHERE id=? AND costId=?',
    runId ? uuid(runId) : cost.allocationId,
    cost.id,
  );
  ensure(run, '배부 이력을 찾을 수 없습니다.', 404);
  const [allocations, runs, payments, events] = await Promise.all([
    all<CostAllocation>(
      'SELECT * FROM cost_allocations WHERE runId=? ORDER BY position',
      run.id,
    ),
    all<CostRun>(
      'SELECT * FROM cost_runs WHERE costId=? ORDER BY createdAt DESC,rowid DESC',
      cost.id,
    ),
    all(
      'SELECT id,amount,reference,memo,actorName,createdAt FROM cost_payments WHERE costId=? ORDER BY createdAt DESC,rowid DESC',
      cost.id,
    ),
    all(
      'SELECT * FROM cost_events WHERE costId=? ORDER BY createdAt DESC,rowid DESC',
      cost.id,
    ),
  ]);
  return { cost, run, allocations, runs, payments, events };
}
export async function listCosts(member: Member, params: URLSearchParams) {
  admin(member);
  const period = billingPeriod(
      params.get('period') || billingToday().slice(0, 7),
    ),
    page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const where = ['c.period=?'],
    values: unknown[] = [period];
  for (const key of ['flightId', 'supplierId'])
    if (params.get(key)) {
      where.push(`c.${key}=?`);
      values.push(uuid(params.get(key)));
    }
  if (params.get('currency')) {
    where.push('c.currency=?');
    values.push(parseCurrency(params.get('currency')));
  }
  const state = params.get('state') || 'posted';
  ensure(
    ['posted', 'void', 'all', 'unpaid', 'unallocated'].includes(state),
    '조회 상태를 확인하세요.',
  );
  if (state !== 'all') {
    where.push('c.status=?');
    values.push(state === 'void' ? 'void' : 'posted');
  }
  if (state === 'unpaid') where.push('c.paid<c.amount');
  if (state === 'unallocated') where.push("r.method='unallocated'");
  const q = (params.get('q') || '').trim().slice(0, 100);
  where.push("instr(c.documentNo||' '||c.supplierName||' '||c.flightCode,?)>0");
  values.push(q);
  const clause = where.join(' AND '),
    join = 'cost_entries c JOIN cost_runs r ON r.id=c.allocationId';
  const [rows, count, totals] = await Promise.all([
    all(
      `SELECT c.*,r.method FROM ${join} WHERE ${clause} ORDER BY c.createdAt DESC,c.id DESC LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM ${join} WHERE ${clause}`,
      ...values,
    ),
    all(
      `SELECT c.currency,SUM(CASE WHEN c.status='posted' THEN c.amount ELSE 0 END) amount,SUM(CASE WHEN c.status='posted' THEN c.paid ELSE 0 END) paid,SUM(CASE WHEN c.status='posted' AND r.method='unallocated' THEN c.amount ELSE 0 END) unallocated FROM ${join} WHERE ${clause} GROUP BY c.currency`,
      ...values,
    ),
  ]);
  return { rows, total: count?.n || 0, totals, page, period };
}
export async function costCandidates(member: Member, params: URLSearchParams) {
  admin(member);
  const flightId = uuid(params.get('flightId')),
    page = Number(params.get('page') || 0),
    q = (params.get('q') || '').trim().slice(0, 100);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const where =
    "b.flightId=? AND o.status!='cancelled' AND instr(o.reference||' '||o.merchantName,?)>0";
  const [rows, count] = await Promise.all([
    all(
      `SELECT o.id,o.reference,o.merchantName,o.boxes,o.weight,o.currency FROM orders o JOIN shipment_flights b ON b.orderId=o.id WHERE ${where} ORDER BY o.id LIMIT 50 OFFSET ?`,
      flightId,
      q,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM orders o JOIN shipment_flights b ON b.orderId=o.id WHERE ${where}`,
      flightId,
      q,
    ),
  ]);
  return { rows, total: count?.n || 0, page };
}
