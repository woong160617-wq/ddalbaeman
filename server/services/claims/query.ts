import type { Member } from '@/domain/types';
import { all, first } from '@/server/db';
import { ensure, number } from '@/domain/validation';
import { claimAccess } from './access';
export async function claimList(m: Member, p: URLSearchParams) {
  const page = number(Number(p.get('page') || 0), '페이지', 0, 10000, true),
    q = (p.get('q') || '').slice(0, 100),
    status = p.get('status') || 'active',
    kind = p.get('kind') || 'all';
  ensure(
    ['all', 'active', 'open', 'investigating', 'resolved', 'rejected'].includes(
      status,
    ),
    '클레임 상태를 확인하세요.',
  );
  ensure(
    ['all', 'damage', 'loss', 'return'].includes(kind),
    '클레임 유형을 확인하세요.',
  );
  let scope = '1=1';
  const values: unknown[] = [];
  if (m.role === 'merchant') {
    scope = 'c.merchantId=?';
    values.push(m.partnerId);
  }
  if (m.role === 'driver') {
    scope = '(o.driverId=? OR d.driverId=?)';
    values.push(m.partnerId, m.partnerId);
  }
  const clause = `${scope} AND instr(c.reference||' '||c.description,?)>0 AND ${status === 'active' ? "c.status IN ('open','investigating')" : status === 'all' ? '1=1' : 'c.status=?'} AND ${kind === 'all' ? '1=1' : 'c.kind=?'}`;
  values.push(q);
  if (!['active', 'all'].includes(status)) values.push(status);
  if (kind !== 'all') values.push(kind);
  const from =
    'shipment_claims c JOIN orders o ON o.id=c.orderId LEFT JOIN deliveries d ON d.orderId=o.id';
  const [rows, count] = await Promise.all([
    all(
      `SELECT c.* FROM ${from} WHERE ${clause} ORDER BY c.dueAt,c.id LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM ${from} WHERE ${clause}`,
      ...values,
    ),
  ]);
  return { rows, total: count?.n || 0 };
}
export async function claimDetail(m: Member, key: string) {
  const claim = await claimAccess(m, key);
  return {
    claim,
    events: await all(
      'SELECT id,action,note,actorName,payload,createdAt FROM claim_events WHERE claimId=? ORDER BY createdAt,id',
      key,
    ),
    files: await all(
      'SELECT id,filename,size FROM claim_files WHERE claimId=? ORDER BY createdAt',
      key,
    ),
  };
}
