import { admin } from '@/server/auth';
import { all, database, first, id, now, statement } from '@/server/db';
import { ensure, text, number } from '@/domain/validation';
import type { Registration } from '@/domain/registration';
import type { Member, Partner } from '@/domain/types';
export async function registrationList(
  member: Member,
  params: URLSearchParams,
) {
  admin(member);
  const status = params.get('status') || 'pending';
  ensure(
    ['pending', 'approved', 'rejected'].includes(status),
    '심사 상태를 선택하세요.',
  );
  const q = (params.get('q') || '').trim().slice(0, 100),
    page = number(Number(params.get('page') || 0), '페이지', 0, 100000, true);
  const where =
    'status=? AND (instr(lower(name),lower(?))>0 OR instr(lower(email),lower(?))>0 OR instr(lower(company),lower(?))>0 OR instr(phone,?)>0)';
  const [applications, count, pending] = await Promise.all([
    all<Registration>(
      `SELECT * FROM registrations WHERE ${where} ORDER BY createdAt DESC,userId LIMIT 30 OFFSET ?`,
      status,
      q,
      q,
      q,
      q,
      page * 30,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM registrations WHERE ${where}`,
      status,
      q,
      q,
      q,
      q,
    ),
    first<{ n: number }>(
      "SELECT COUNT(*) n FROM registrations WHERE status='pending'",
    ),
  ]);
  return { applications, total: count?.n || 0, pending: pending?.n || 0, page };
}
export async function reviewRegistration(
  member: Member,
  userId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  ensure(userId !== member.id, '자신의 가입 신청은 심사할 수 없습니다.');
  const application = await first<Registration>(
    'SELECT * FROM registrations WHERE userId=?',
    userId,
  );
  ensure(
    application?.status === 'pending',
    '승인 대기 중인 신청이 아닙니다.',
    409,
  );
  const approve = data.approve;
  ensure(typeof approve === 'boolean', '승인 또는 반려를 선택하세요.');
  const reason = text(data.reason ?? '', '심사 메모', 500, !approve),
    expected = text(data.revision, '신청 버전', 36);
  ensure(
    expected === application.revision,
    '신청이 변경되었습니다. 다시 확인하세요.',
    409,
  );
  const revision = id(),
    stamp = now();
  let partnerId: string | null = null;
  let newPartner: Partner | null = null;
  let guard = '1=1';
  const guardArgs: unknown[] = [];
  if (approve) {
    ensure(
      !(await first('SELECT id FROM members WHERE id=?', userId)),
      '이미 가입한 계정입니다.',
      409,
    );
    if (application.role === 'admin')
      ensure(
        data.confirmAdmin === true,
        '전체 관리 권한 부여를 명시적으로 확인하세요.',
      );
    else {
      const linked = typeof data.partnerId === 'string' ? data.partnerId : '';
      if (linked) {
        const p = await first<Partner>(
          'SELECT * FROM partners WHERE id=? AND kind=? AND active=1',
          linked,
          application.role,
        );
        ensure(p, '연결할 업체·기사를 확인하세요.');
        partnerId = p.id;
        guard =
          'EXISTS(SELECT 1 FROM partners WHERE id=? AND kind=? AND active=1)';
        guardArgs.push(partnerId, application.role);
      } else {
        const hubId = text(data.hubId, '지정 입고지');
        ensure(
          await first('SELECT id FROM hubs WHERE id=? AND active=1', hubId),
          '사용 가능한 입고지를 선택하세요.',
        );
        partnerId = id();
        newPartner = {
          id: partnerId,
          kind: application.role,
          name:
            application.role === 'merchant'
              ? application.company
              : application.name,
          phone: application.phone,
          address: application.address,
          hubId,
          vehicle: application.vehicle,
          capacity:
            application.role === 'driver'
              ? number(data.capacity, '적재 가능 박스', 1, 10000, true)
              : 100,
          available: application.role === 'driver' ? 0 : 1,
          active: 1,
        };
        guard = 'EXISTS(SELECT 1 FROM hubs WHERE id=? AND active=1)';
        guardArgs.push(hubId);
      }
    }
  }
  const commands = [
    statement(
      `UPDATE registrations SET status=?,partnerId=?,reviewNote=?,reviewedBy=?,reviewedAt=?,updatedAt=?,revision=? WHERE userId=? AND status='pending' AND revision=? AND NOT EXISTS(SELECT 1 FROM members WHERE id=?) AND (${guard})`,
      approve ? 'approved' : 'rejected',
      partnerId,
      reason,
      member.id,
      stamp,
      stamp,
      revision,
      userId,
      expected,
      userId,
      ...guardArgs,
    ),
  ];
  if (newPartner) {
    const keys = Object.keys(newPartner);
    commands.push(
      statement(
        `INSERT INTO partners (${keys.join(',')}) SELECT ${keys.map(() => '?').join(',')} WHERE EXISTS(SELECT 1 FROM registrations WHERE userId=? AND revision=?)`,
        ...Object.values(newPartner),
        userId,
        revision,
      ),
    );
  }
  if (approve)
    commands.push(
      statement(
        "INSERT INTO members (id,name,email,role,partnerId,active) SELECT userId,name,email,role,partnerId,1 FROM registrations WHERE userId=? AND revision=? AND status='approved'",
        userId,
        revision,
      ),
    );
  commands.push(
    statement(
      'INSERT INTO registration_events (id,userId,actorId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM registrations WHERE userId=? AND revision=?)',
      id(),
      userId,
      member.id,
      member.name,
      approve ? '가입 승인' : '가입 반려',
      reason ||
        (application.role === 'admin'
          ? '전체 관리 권한 부여'
          : newPartner
            ? '신규 거래처 생성'
            : '기존 거래처 연결'),
      stamp,
      userId,
      revision,
    ),
  );
  const result = await database().batch(commands);
  ensure(
    result[0].meta.changes === 1,
    '다른 관리자가 처리했거나 연결 대상이 변경되었습니다.',
    409,
  );
  return { ok: true, partnerId };
}
