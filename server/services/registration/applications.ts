import { identity } from '@/server/auth';
import { all, database, first, id, now, statement } from '@/server/db';
import { ensure, text, phone } from '@/domain/validation';
import type { Registration } from '@/domain/registration';
import type { Member } from '@/domain/types';
export async function signupState() {
  const user = await identity();
  const [member, application] = await Promise.all([
    first<Member>('SELECT * FROM members WHERE id=?', user.userId),
    first<Registration>(
      'SELECT * FROM registrations WHERE userId=?',
      user.userId,
    ),
  ]);
  return {
    user: { displayName: user.displayName, email: user.email },
    member,
    application,
  };
}
export async function applyForMembership(data: Record<string, unknown>) {
  const user = await identity();
  ensure(
    !(await first('SELECT id FROM members WHERE id=?', user.userId)),
    '이미 가입한 계정입니다. 관리자에게 정보 변경을 요청하세요.',
    409,
  );
  const existing = await first<Registration>(
    'SELECT * FROM registrations WHERE userId=?',
    user.userId,
  );
  ensure(
    !existing || existing.status === 'rejected',
    '이미 제출한 신청입니다. 심사 결과를 확인하세요.',
    409,
  );
  const role = data.role;
  ensure(
    role === 'merchant' || role === 'driver' || role === 'admin',
    '가입 유형을 선택하세요.',
  );
  const country = text(data.country, '국가', 2);
  ensure(['KR', 'CN', 'VN', 'US'].includes(country), '국가를 선택하세요.');
  ensure(data.consent === true, '가입 정보의 운영 관리 사용에 동의해 주세요.');
  const stamp = now(),
    revision = id();
  const values = {
    userId: user.userId,
    name: text(data.name, '담당자 이름', 100),
    email: user.email,
    role,
    company: text(data.company ?? '', '업체명', 150, role === 'merchant'),
    phone: phone(data.phone),
    address: text(data.address, '주소', 400),
    country,
    businessNumber: text(
      data.businessNumber ?? '',
      '사업자 식별번호',
      50,
      false,
    ),
    vehicle: text(data.vehicle ?? '', '차량 정보', 100, role === 'driver'),
    note: text(data.note ?? '', '가입 메모', 500, false),
    status: 'pending',
    partnerId: null,
    reviewNote: '',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: existing?.createdAt || stamp,
    updatedAt: stamp,
    revision,
  };
  const keys = Object.keys(values);
  const result = await database().batch([
    statement(
      `INSERT INTO registrations (${keys.join(',')}) SELECT ${keys.map(() => '?').join(',')} WHERE NOT EXISTS(SELECT 1 FROM members WHERE id=?) ON CONFLICT(userId) DO UPDATE SET ${keys
        .filter((k) => !['userId', 'createdAt'].includes(k))
        .map((k) => `${k}=excluded.${k}`)
        .join(
          ',',
        )} WHERE registrations.status='rejected' AND registrations.revision=?`,
      ...Object.values(values),
      user.userId,
      existing?.revision || '',
    ),
    statement(
      'INSERT INTO registration_events (id,userId,actorId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM registrations WHERE userId=? AND revision=?)',
      id(),
      user.userId,
      user.userId,
      values.name,
      existing ? '재신청' : '가입 신청',
      '운영 관리 목적 정보 사용 동의 · ' + role,
      stamp,
      user.userId,
      revision,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '계정 또는 신청 상태가 바뀌었습니다. 새로고침하세요.',
    409,
  );
  return { ok: true };
}
export async function ownRegistrationEvents() {
  const user = await identity();
  return all(
    'SELECT action,detail,createdAt FROM registration_events WHERE userId=? ORDER BY createdAt DESC LIMIT 50',
    user.userId,
  );
}
