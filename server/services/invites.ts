import { admin, identity } from '../auth';
import { ensure, text } from '@/domain/validation';
import type { Member, Partner } from '@/domain/types';
import { first, statement, id, now, database } from '../db';
async function hash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
export async function createInvite(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const partner = await first<Partner>(
    'SELECT * FROM partners WHERE id=? AND active=1',
    text(data.partnerId, '업체 또는 기사'),
  );
  ensure(partner, '사용 가능한 업체 또는 기사를 선택하세요.');
  const token = id() + id();
  const expiresAt = new Date(Date.now() + 86400000).toISOString();
  await statement(
    'INSERT INTO invites (id,tokenHash,role,partnerId,expiresAt) VALUES (?,?,?,?,?)',
    id(),
    await hash(token),
    partner.kind,
    partner.id,
    expiresAt,
  ).run();
  return { token, expiresAt };
}
export async function acceptInvite(data: Record<string, unknown>) {
  const user = await identity();
  ensure(
    !(await first('SELECT id FROM members WHERE id=?', user.userId)),
    '이미 참여한 계정입니다.',
  );
  const tokenHash = await hash(text(data.token, '초대 코드', 100));
  const invitation = await first<{
    id: string;
    role: string;
    partnerId: string;
    expiresAt: string;
    usedBy: string | null;
  }>('SELECT * FROM invites WHERE tokenHash=?', tokenHash);
  ensure(
    invitation && !invitation.usedBy && invitation.expiresAt > now(),
    '초대 코드가 잘못되었거나 만료되었습니다.',
  );
  ensure(
    await first(
      'SELECT id FROM partners WHERE id=? AND active=1',
      invitation.partnerId,
    ),
    '사용이 중지된 초대입니다.',
  );
  const result = await database().batch([
    statement(
      'UPDATE invites SET usedBy=? WHERE id=? AND usedBy IS NULL AND expiresAt>?',
      user.userId,
      invitation.id,
      now(),
    ),
    statement(
      'INSERT INTO members (id,name,email,role,partnerId,active) SELECT ?,?,?,?,?,1 WHERE EXISTS (SELECT 1 FROM invites WHERE id=? AND usedBy=?)',
      user.userId,
      user.displayName,
      user.email,
      invitation.role,
      invitation.partnerId,
      invitation.id,
      user.userId,
    ),
    statement(
      "UPDATE registrations SET status='approved',role=?,partnerId=?,reviewNote='관리자 초대 코드로 가입',reviewedAt=?,updatedAt=?,revision=? WHERE userId=? AND status<>'approved' AND EXISTS(SELECT 1 FROM members WHERE id=? AND partnerId=?)",
      invitation.role,
      invitation.partnerId,
      now(),
      now(),
      id(),
      user.userId,
      user.userId,
      invitation.partnerId,
    ),
  ]);
  ensure(result[0].meta.changes === 1, '이미 사용한 초대 코드입니다.', 409);
  return { ok: true };
}
