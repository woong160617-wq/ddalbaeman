import { getChatGPTUser } from '@/app/chatgpt-auth';
import { env } from 'cloudflare:workers';
import { ensure } from '@/domain/validation';
import { database, first, statement } from './db';
import type { Member, Order } from '@/domain/types';
import { accessContext } from './access-context';
import { staffRouteAllowed, type StaffProfile } from '@/domain/staff';
export async function identity() {
  const user = await getChatGPTUser();
  ensure(user, '로그인이 필요합니다.', 401);
  return user;
}
async function lookupMember(userId: string) {
  return first<Member & { partnerActive: number | null }>(
    'SELECT m.*,p.active partnerActive FROM members m LEFT JOIN partners p ON p.id=m.partnerId WHERE m.id=?',
    userId,
  );
}
function activeMember(member: Awaited<ReturnType<typeof lookupMember>>) {
  ensure(member, '회원가입 신청 또는 초대 코드로 참여하세요.', 403);
  ensure(member.active === 1, '사용이 중지된 계정입니다.', 403);
  if (member.partnerId) {
    ensure(
      member.partnerActive === 1,
      '사용이 중지된 업체 또는 기사입니다.',
      403,
    );
  }
  const { partnerActive: _, ...result } = member;
  return result;
}
async function withStaff(member: Member, route?: string) {
  if (member.role === 'admin') {
    const owner = env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
    const access = await first<{ profile: StaffProfile }>(
      'SELECT profile FROM staff_access WHERE memberId=?',
      member.id,
    );
    member.staffProfile =
      owner && owner === member.email.toLowerCase()
        ? 'owner'
        : access?.profile || 'reception';
  }
  const context = accessContext.getStore();
  ensure(
    staffRouteAllowed(member, route || context?.route || ''),
    '담당 업무 권한이 없습니다.',
    403,
  );
  if (context) context.member = member;
  return member;
}
export async function actor(route?: string) {
  const user = await identity();
  return withStaff(activeMember(await lookupMember(user.userId)), route);
}
export async function bootstrap() {
  const user = await identity();
  const existing = await lookupMember(user.userId);
  if (existing) return withStaff(activeMember(existing), 'GET /api/workspace');
  // An anonymous tracking entry point may later be published. A visitor must
  // never acquire the first administrator account merely by signing in first.
  const ownerEmail = env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || user.email.toLowerCase() !== ownerEmail) return actor();
  await database().batch([
    statement(
      'INSERT INTO members (id,name,email,role,active) SELECT ?,?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM members)',
      user.userId,
      user.displayName,
      user.email,
      'admin',
    ),
  ]);
  return actor();
}
export function admin(member: Member) {
  ensure(member.role === 'admin', '관리자만 처리할 수 있습니다.', 403);
}
export function canRead(member: Member, order: Order) {
  return (
    member.role === 'admin' ||
    (member.role === 'merchant' && order.merchantId === member.partnerId) ||
    (member.role === 'driver' && order.driverId === member.partnerId)
  );
}
export function ownOrder(member: Member, order: Order) {
  ensure(canRead(member, order), '이 오더에 접근할 권한이 없습니다.', 403);
}
export function canOperate(member: Member, order: Order) {
  ensure(
    member.role === 'admin' ||
      (member.role === 'driver' && order.driverId === member.partnerId),
    '담당 기사 또는 관리자만 처리할 수 있습니다.',
    403,
  );
}
