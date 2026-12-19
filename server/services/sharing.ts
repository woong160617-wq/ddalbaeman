import { actor, identity } from '@/server/auth';
import { all, first, statement, database, id, now } from '@/server/db';
import { ensure, number, phone, text } from '@/domain/validation';
import { supervisor } from '@/domain/staff';
import type { SharedSpace, Reservation, ShareView } from '@/domain/sharing';
import { receiveAtSpace } from './scanning';
import { carryMode } from '@/domain/dispatch';

const fields = `s.id,s.name,s.area,s.kind,s.address,s.phone,s.opens,s.closes,s.timezone,s.status,s.revision,s.reviewNote,s.accepting,s.capacity,
 COALESCE((SELECT sum(r.boxes) FROM space_reservations r WHERE r.spaceId=s.id AND r.releasedAt IS NULL),0) reserved`;

// Hosts can apply after sign-in without acquiring any membership privileges.
async function participant() {
  const user = await identity();
  const registered = await first(
    'SELECT id FROM members WHERE id=?',
    user.userId,
  );
  const member = registered ? await actor('GET /api/sharing') : null;
  return { uid: user.userId, member, manager: !!member && supervisor(member) };
}
export async function sharingView(): Promise<ShareView> {
  const { uid, manager } = await participant();
  const own = await first<SharedSpace>(
    `SELECT ${fields} FROM shared_spaces s WHERE ownerId=?`,
    uid,
  );
  const requests = manager
    ? await all<SharedSpace>(
        `SELECT ${fields} FROM shared_spaces s WHERE status='pending' ORDER BY createdAt LIMIT 50`,
      )
    : [];
  const incoming =
    own?.status === 'approved'
      ? await all<Reservation>(
          `SELECT r.orderId,o.reference,r.boxes,o.receivedCount,o.deadline FROM space_reservations r JOIN orders o ON o.id=r.orderId WHERE r.spaceId=? AND r.releasedAt IS NULL ORDER BY o.deadline`,
          own.id,
        )
      : [];
  const held = manager
    ? await all<ShareView['held'][number]>(
        `SELECT r.orderId,s.name,o.reference,r.boxes FROM space_reservations r JOIN orders o ON o.id=r.orderId JOIN shared_spaces s ON r.spaceId=s.id WHERE r.releasedAt IS NULL AND o.status='received' ORDER BY o.deadline`,
      )
    : [];
  return { own, manager, requests, incoming, held };
}

export async function changeSharing(data: Record<string, unknown>) {
  const { uid, manager, member } = await participant();
  const action = data.action,
    stamp = now(),
    revision = id();
  if (action === 'limit') {
    ensure(
      manager ||
        (member?.role === 'driver' &&
          member.partnerId &&
          (data.driverId === undefined || data.driverId === member.partnerId)),
      '기사만 직접 배차받을 수 있습니다.',
      403,
    );
    const limit = number(data.limit, '하루 건수', 0, 2, true);
    const result = await statement(
      "UPDATE partners SET dailyLimit=? WHERE id=? AND kind='driver' AND active=1",
      limit,
      manager ? text(data.driverId, '기사') : member!.partnerId,
    ).run();
    ensure(result.meta.changes === 1, '운행 가능한 기사를 선택하세요.', 409);
    return { limit };
  }
  if (action === 'mode') {
    ensure(
      manager ||
        (member?.role === 'driver' &&
          member.partnerId &&
          (data.driverId === undefined || data.driverId === member.partnerId)),
      '기사만 직접 배차받을 수 있습니다.',
      403,
    );
    const mode = carryMode(data.mode);
    ensure(mode === data.mode, '이동 수단을 선택하세요.');
    const result = await statement(
      "UPDATE partners SET mode=? WHERE id=? AND kind='driver' AND active=1",
      mode,
      manager ? text(data.driverId, '기사') : member!.partnerId,
    ).run();
    ensure(result.meta.changes === 1, '운행 가능한 기사를 선택하세요.', 409);
    return { mode };
  }
  if (action === 'apply') {
    const name = text(data.name, '입고지명', 60),
      area = text(data.area, '픽업 지역', 60);
    const address = text(data.address, '입고 주소', 400),
      contact = phone(data.phone);
    const publicText = (name + ' ' + area).replace(/[\s()-]/g, '');
    ensure(
      !publicText.includes(contact.replace('+', '')) &&
        !publicText.includes(address.replace(/[\s()-]/g, '')),
      '공개 이름과 동네에 상세 주소나 전화번호를 적지 마세요.',
    );
    const kind = data.kind,
      zone = data.timezone;
    ensure(kind === 'home' || kind === 'space', '집하지 유형을 확인하세요.');
    ensure(
      zone === 'Asia/Seoul' || zone === 'Asia/Shanghai',
      '시간대를 선택하세요.',
    );
    const opens = text(data.opens, '마감시간', 5),
      closes = text(data.closes, '마감시간', 5);
    ensure(
      [opens, closes].every((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) &&
        opens < closes,
      '시작 시간은 마감보다 빨라야 합니다.',
    );
    const capacity = number(data.capacity, '보관 가능 박스', 1, 1000, true);
    ensure(data.consent === true, '주소 공개 범위를 확인하세요.');
    const result = await statement(
      `INSERT INTO shared_spaces(id,ownerId,name,area,address,phone,kind,timezone,opens,closes,capacity,status,createdAt,updatedAt,revision)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?)
    ON CONFLICT(ownerId) DO UPDATE SET name=excluded.name,area=excluded.area,address=excluded.address,phone=excluded.phone,kind=excluded.kind,timezone=excluded.timezone,opens=excluded.opens,closes=excluded.closes,capacity=excluded.capacity,status='pending',reviewNote='',reviewedBy=NULL,updatedAt=excluded.updatedAt,revision=excluded.revision
    WHERE shared_spaces.status='rejected' AND shared_spaces.revision=?`,
      id(),
      uid,
      name,
      area,
      address,
      contact,
      kind,
      zone,
      opens,
      closes,
      capacity,
      stamp,
      stamp,
      revision,
      typeof data.revision === 'string' ? data.revision : '',
    ).run();
    ensure(
      result.meta.changes === 1,
      '이미 제출한 신청입니다. 심사 결과를 확인하세요.',
      409,
    );
    return { revision };
  }
  if (action === 'approve' || action === 'reject') {
    ensure(manager, '담당 업무 권한이 없습니다.', 403);
    const spaceId = text(data.id, '입고지'),
      previous = text(data.revision, '식별번호');
    const approved = action === 'approve';
    const note = approved ? '' : text(data.reason, '반려 사유', 300);
    const result = await database().batch([
      statement(
        `UPDATE shared_spaces SET status=?,accepting=?,reviewNote=?,reviewedBy=?,revision=?,updatedAt=? WHERE id=? AND status='pending' AND revision=? AND (ownerId<>? OR ?=1)`,
        approved ? 'approved' : 'rejected',
        approved ? 1 : 0,
        note,
        uid,
        revision,
        stamp,
        spaceId,
        previous,
        uid,
        uid === 'local-desktop' && member?.email === 'owner@desktop.invalid'
          ? 1
          : 0,
      ),
      // Keep exact addresses out of generic directories, labels and tracking.
      statement(
        `INSERT INTO hubs(id,name,company,address,phone,cutoff,timezone,active,kind)
     SELECT id,name,area,'','',closes,timezone,1,kind FROM shared_spaces WHERE id=? AND revision=? AND status='approved'`,
        spaceId,
        revision,
      ),
    ]);
    ensure(
      result[0].meta.changes === 1,
      '신청 상태가 바뀌었거나 본인 신청입니다. 다른 관리자가 확인해 주세요.',
      409,
    );
    return { revision };
  }
  const own = await first<{ id: string; name: string }>(
    "SELECT id,name FROM shared_spaces WHERE ownerId=? AND status='approved'",
    uid,
  );
  if (action === 'recover') {
    ensure(manager && member, '담당 업무 권한이 없습니다.', 403);
    return release(
      text(data.orderId, '오더'),
      uid,
      member.name,
      null,
      text(data.reason, '처리 사유', 300),
    );
  }
  ensure(own, '담당 업무 권한이 없습니다.', 403);
  if (action === 'accepting') {
    ensure(typeof data.accepting === 'boolean', '계정 상태를 확인하세요.');
    const result = await statement(
      "UPDATE shared_spaces SET accepting=?,revision=?,updatedAt=? WHERE id=? AND ownerId=? AND status='approved' AND revision=?",
      data.accepting ? 1 : 0,
      revision,
      stamp,
      own.id,
      uid,
      text(data.revision, '식별번호'),
    ).run();
    ensure(
      result.meta.changes === 1,
      '상태가 변경되었습니다. 새로고침하세요.',
      409,
    );
    return { revision };
  }
  if (action === 'receive') {
    return receiveAtSpace(
      {
        id: uid,
        name: own.name,
        spaceId: own.id,
        partnerId: member?.partnerId || null,
      },
      data.code,
    );
  }
  if (action === 'release') {
    return release(
      text(data.orderId, '오더'),
      uid,
      own.name,
      own.id,
      '박스 전량 반출 확인',
    );
  }
  ensure(false, '지원하지 않는 작업입니다.');
}
async function release(
  oid: string,
  uid: string,
  name: string,
  spaceId: string | null,
  detail: string,
) {
  const result = await database().batch([
    statement(
      `UPDATE space_reservations SET releasedAt=?,releasedBy=? WHERE orderId=? AND releasedAt IS NULL
    AND EXISTS(SELECT 1 FROM orders WHERE id=? AND hubId=space_reservations.spaceId AND status='received' AND receivedCount=boxes)
    AND (? IS NULL OR EXISTS(SELECT 1 FROM shared_spaces WHERE id=space_reservations.spaceId AND id=? AND ownerId=? AND status='approved'))`,
      now(),
      uid,
      oid,
      oid,
      spaceId,
      spaceId,
      uid,
    ),
    statement(
      'INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE changes()=1',
      id(),
      oid,
      name,
      spaceId ? '보관 종료' : '관리자 반출 확인',
      detail,
      now(),
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '전체 입고 후 한 번만 반출할 수 있습니다.',
    409,
  );
  return { id: oid };
}
