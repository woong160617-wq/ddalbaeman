import { admin } from '@/server/auth';
import { all, first } from '@/server/db';
import { ensure, number } from '@/domain/validation';
import type { Member } from '@/domain/types';
import type { RegisteredMember } from '@/domain/registration';
export async function memberDirectory(member: Member, params: URLSearchParams) {
  admin(member);
  const role = params.get('role') || 'all',
    state = params.get('state') || 'all';
  ensure(
    ['all', 'merchant', 'driver', 'admin'].includes(role) &&
      ['all', 'active', 'inactive'].includes(state),
    '회원 필터를 확인하세요.',
  );
  const q = (params.get('q') || '').trim().slice(0, 100),
    page = number(Number(params.get('page') || 0), '페이지', 0, 100000, true);
  const where =
    "(?='all' OR m.role=?) AND (?='all' OR m.active=?) AND (instr(lower(m.name),lower(?))>0 OR instr(lower(m.email),lower(?))>0 OR instr(lower(COALESCE(p.name,'')),lower(?))>0 OR instr(COALESCE(p.phone,''),?)>0)";
  const args = [role, role, state, state === 'active' ? 1 : 0, q, q, q, q];
  const [members, count] = await Promise.all([
    all<RegisteredMember>(
      `SELECT m.*,p.name partnerName,COALESCE(p.phone,r.phone) phone,r.country,r.company,r.businessNumber,r.reviewedAt joinedAt,
      CASE m.role WHEN 'merchant' THEN (SELECT COUNT(*) FROM orders o WHERE o.merchantId=m.partnerId) WHEN 'driver' THEN (SELECT COUNT(*) FROM orders o WHERE o.driverId=m.partnerId) ELSE 0 END orderCount,
      CASE m.role WHEN 'merchant' THEN (SELECT COUNT(*) FROM orders o WHERE o.merchantId=m.partnerId AND o.status NOT IN ('received','cancelled')) WHEN 'driver' THEN (SELECT COUNT(*) FROM orders o WHERE o.driverId=m.partnerId AND o.status NOT IN ('received','cancelled')) ELSE 0 END pendingOrders
      FROM members m LEFT JOIN partners p ON p.id=m.partnerId LEFT JOIN registrations r ON r.userId=m.id WHERE ${where} ORDER BY m.name,m.id LIMIT 30 OFFSET ?`,
      ...args,
      page * 30,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM members m LEFT JOIN partners p ON p.id=m.partnerId WHERE ${where}`,
      ...args,
    ),
  ]);
  return { members, total: count?.n || 0, page };
}
