import type { Member } from '@/domain/types';
import { admin, ownOrder } from '@/server/auth';
import { all, first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
import { getConsol, getFlight, orderFields, orderFrom } from './common';
import { capacityOverview } from '../capacity/query';
export async function listConsols(member: Member, params: URLSearchParams) {
  admin(member);
  const page = Number(params.get('page') || 0),
    q = (params.get('q') || '').trim().toUpperCase(),
    fid = params.get('flightId'),
    status = params.get('status') || 'all';
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  ensure(
    ['all', 'draft', 'sealed', 'loaded', 'void'].includes(status),
    '편성 상태를 확인하세요.',
  );
  const where = ["instr(upper(c.number||' '||c.provider||' '||f.code),?)>0"],
    v: unknown[] = [q.slice(0, 100)];
  if (fid) {
    where.push('c.flightId=?');
    v.push(uuid(fid));
  }
  if (status !== 'all') {
    where.push('c.status=?');
    v.push(status);
  }
  const join = 'consols c JOIN flights f ON f.id=c.flightId',
    clause = where.join(' AND ');
  const [rows, count] = await Promise.all([
    all(
      `SELECT c.*,f.code flightCode,(SELECT count(*) FROM consol_items i WHERE i.consolId=c.id AND i.activeKey IS NOT NULL) orderCount,(SELECT COALESCE(sum(boxes),0) FROM consol_items i WHERE i.consolId=c.id AND i.activeKey IS NOT NULL) boxes FROM ${join} WHERE ${clause} ORDER BY c.createdAt DESC,c.id LIMIT 50 OFFSET ?`,
      ...v,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM ${join} WHERE ${clause}`,
      ...v,
    ),
  ]);
  return { rows, total: count?.n || 0 };
}
export async function consolDetail(member: Member, id: string) {
  const consol = await getConsol(member, id);
  const [flight, items, events] = await Promise.all([
    getFlight(consol.flightId),
    all(
      'SELECT i.*,o.status,o.receivedCount FROM consol_items i JOIN orders o ON o.id=i.orderId WHERE i.consolId=? ORDER BY i.activeKey IS NULL,i.createdAt,i.id',
      id,
    ),
    all(
      'SELECT id,action,reason,actorName,createdAt FROM consol_events WHERE consolId=? ORDER BY createdAt DESC,rowid DESC',
      id,
    ),
  ]);
  return { consol, flight, items, events,capacity:await capacityOverview(consol.flightId) };
}
export async function consolCandidates(
  member: Member,
  params: URLSearchParams,
) {
  admin(member);
  const fid = uuid(params.get('flightId')),
    page = Number(params.get('page') || 0),
    q = (params.get('q') || '').slice(0, 100),
    available = params.get('available') === '1';
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const where =
    "s.flightId=? AND o.status!='cancelled' AND instr(o.reference||' '||o.merchantName,?)>0" +
    (available ? ' AND ci.id IS NULL AND d.orderId IS NULL' : '');
  const [rows, count] = await Promise.all([
    all(
      `SELECT ${orderFields} FROM ${orderFrom} WHERE ${where} ORDER BY o.reference LIMIT 50 OFFSET ?`,
      fid,
      q,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM ${orderFrom} WHERE ${where}`,
      fid,
      q,
    ),
  ]);
  return { rows, total: count?.n || 0 };
}
export async function routeHistory(member: Member, orderId: string) {
  const order = await first<import('@/domain/types').Order>(
    'SELECT * FROM orders WHERE id=?',
    uuid(orderId),
  );
  ensure(order, '오더를 찾을 수 없습니다.', 404);
  ownOrder(member, order);
  return {
    rows: await all(
      'SELECT c.id,c.sourceCode,c.targetCode,c.reason,c.actorName,c.createdAt,i.oldDeadline,i.newDeadline FROM route_change_items i JOIN route_changes c ON c.id=i.changeId WHERE i.orderId=? ORDER BY c.createdAt DESC,c.rowid DESC',
      orderId,
    ),
  };
}
