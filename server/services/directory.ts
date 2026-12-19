import type { Member, Partner } from '@/domain/types';
import {env} from 'cloudflare:workers';
import { ensure, text, phone, number } from '@/domain/validation';
import { admin } from '../auth';
import { all, first, id, now, statement, database } from '../db';
import { coarse, place } from '@/domain/dispatch';
// Optional coarse position: both numbers or neither, kept on a 0.01 degree grid.
function spot(data: Record<string, unknown>): [number, number] | [null, null] {
  if ((data.lat ?? null) === null && (data.lon ?? null) === null)
    return [null, null];
  const p = place(data.lat, data.lon);
  ensure(p, '위치 좌표를 확인하세요.');
  return [coarse(p.lat), coarse(p.lon)];
}
export async function saveHub(member: Member, data: Record<string, unknown>) {
  admin(member);
  const hubId = typeof data.id === 'string' ? data.id : id();
  ensure(!(await first('SELECT id FROM shared_spaces WHERE id=?',hubId)),'공유 집하지는 내 공간에서 관리하세요.',409);
  const cutoff = text(data.cutoff, '마감시간', 5);
  ensure(
    /^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff),
    '마감시간 형식을 확인하세요.',
  );
  const zone = data.timezone;
  ensure(
    zone === 'Asia/Seoul' || zone === 'Asia/Shanghai',
    '시간대를 선택하세요.',
  );
  const kind = data.kind ?? null;
  ensure(kind === null || kind === 'warehouse' || kind === 'space' || kind === 'home', '집하지 유형을 확인하세요.');
  await statement(
    `INSERT INTO hubs (id,name,company,address,phone,cutoff,timezone,active,kind,lat,lon) VALUES (?,?,?,?,?,?,?,?,COALESCE(?,'warehouse'),?,?) ON CONFLICT(id) DO UPDATE SET kind=COALESCE(?,hubs.kind),name=excluded.name,company=excluded.company,address=excluded.address,phone=excluded.phone,cutoff=excluded.cutoff,timezone=excluded.timezone,active=excluded.active,lat=excluded.lat,lon=excluded.lon`,
    hubId,
    text(data.name, '입고지명', 100),
    text(data.company, '특송회사', 100),
    text(data.address, '입고 주소', 400),
    phone(data.phone),
    cutoff,
    zone,
    data.active === false ? 0 : 1,
    kind,
    ...spot(data),
    kind,
  ).run();
  return { id: hubId };
}
export async function savePartner(
  member: Member,
  data: Record<string, unknown>,
) {
  if (member.role === 'driver') {
    ensure(
      data.id === member.partnerId,
      '본인 정보만 변경할 수 있습니다.',
      403,
    );
    await statement(
      'UPDATE partners SET available=? WHERE id=?',
      data.available === true ? 1 : 0,
      member.partnerId,
    ).run();
    return { id: member.partnerId };
  }
  admin(member);
  const partnerId = typeof data.id === 'string' ? data.id : id();
  const kind = data.kind;
  ensure(
    kind === 'driver' || kind === 'merchant',
    '업체 또는 기사를 선택하세요.',
  );
  const previous = await first<Partner>(
    'SELECT * FROM partners WHERE id=?',
    partnerId,
  );
  ensure(
    !previous || previous.kind === kind,
    '등록된 종류는 변경할 수 없습니다.',
  );
  const hubId = data.hubId ? text(data.hubId, '입고지') : null;
  if (hubId)
    ensure(
      await first('SELECT id FROM hubs WHERE id=? AND active=1', hubId),
      '사용 가능한 입고지를 선택하세요.',
    );
  ensure(kind !== 'driver' || hubId, '기사는 지정 입고지가 필요합니다.');
  if (previous && (previous.hubId !== hubId || data.active === false)) {
    const jobs = await all(
      "SELECT id FROM orders WHERE driverId=? AND status IN ('assigned','picked_up','arrived','issue')",
      partnerId,
    );
    ensure(
      jobs.length === 0,
      '진행 중인 오더를 완료하거나 재배차한 뒤 입고지 변경·사용 중지를 하세요.',
    );
  }
  const contact = phone(data.phone),
    address = text(data.address ?? '', '주소', 400, kind === 'merchant');
  // What couriers see before accepting must not give the street address away.
  const area =
    kind === 'merchant' ? text(data.area ?? '', '픽업 동네', 60, false) : '';
  const shown = area.replace(/[\s()-]/g, '');
  ensure(
    !shown ||
      (!shown.includes(contact.replace('+', '')) &&
        !shown.includes(address.replace(/[\s()-]/g, ''))),
    '공개 이름과 동네에 상세 주소나 전화번호를 적지 마세요.',
  );
  const [lat, lon] = kind === 'merchant' ? spot(data) : [null, null];
  const result = await statement(
    `INSERT INTO partners (id,kind,name,phone,address,hubId,vehicle,capacity,available,active,area,lat,lon) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,phone=excluded.phone,address=excluded.address,hubId=excluded.hubId,vehicle=excluded.vehicle,capacity=excluded.capacity,available=excluded.available,active=excluded.active,area=excluded.area,lat=excluded.lat,lon=excluded.lon WHERE ((excluded.hubId IS partners.hubId AND excluded.active=1) OR NOT EXISTS (SELECT 1 FROM orders WHERE driverId=partners.id AND status IN ('assigned','picked_up','arrived','issue'))) AND excluded.capacity>=COALESCE((SELECT SUM(boxes) FROM orders WHERE driverId=partners.id AND status IN ('assigned','picked_up','arrived','issue')),0)`,
    partnerId,
    kind,
    text(data.name, '이름', 100),
    contact,
    address,
    hubId,
    text(data.vehicle ?? '', '차량', 100, false),
    number(data.capacity ?? 100, '적재 가능 박스', 1, 3000, true),
    data.available === false ? 0 : 1,
    data.active === false ? 0 : 1,
    area,
    lat,
    lon,
  ).run();
  ensure(
    result.meta.changes === 1,
    '진행 중인 물량이 변경되었습니다. 입고지·적재량·사용 상태를 다시 확인하세요.',
    409,
  );
  return { id: partnerId };
}
export async function saveCustomer(
  member: Member,
  data: Record<string, unknown>,
) {
  ensure(member.role !== 'driver', '고객 관리 권한이 없습니다.', 403);
  const merchantId =
    member.role === 'merchant'
      ? member.partnerId
      : text(data.merchantId, '업체');
  ensure(
    await first(
      "SELECT id FROM partners WHERE id=? AND kind='merchant' AND active=1",
      merchantId,
    ),
    '사용 가능한 업체를 선택하세요.',
  );
  const customerId = typeof data.id === 'string' ? data.id : id();
  const previous = await first<{ merchantId: string }>(
    'SELECT merchantId FROM customers WHERE id=?',
    customerId,
  );
  ensure(
    !previous || previous.merchantId === merchantId,
    '다른 업체의 고객은 수정할 수 없습니다.',
    403,
  );
  const customerName = text(data.name, '고객명', 100),
    customerPhone = phone(data.phone);
  const duplicate = await first(
    'SELECT id FROM customers WHERE merchantId=? AND name=? AND phone=? AND id<>?',
    merchantId,
    customerName,
    customerPhone,
    customerId,
  );
  ensure(!duplicate, '동일한 고객명과 연락처로 저장된 고객이 있습니다.', 409);
  await statement(
    'INSERT INTO customers (id,merchantId,name,phone,address,updatedAt) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,phone=excluded.phone,address=excluded.address,updatedAt=excluded.updatedAt',
    customerId,
    merchantId,
    customerName,
    customerPhone,
    text(data.address, '주소', 400),
    now(),
  ).run();
  return { id: customerId };
}
export async function setMemberActive(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const memberId = text(data.id, '계정');
  ensure(memberId !== member.id, '자신의 계정은 중지할 수 없습니다.');
  const target=await first<Member>('SELECT * FROM members WHERE id=?',memberId);
  ensure(target?.email.toLowerCase()!==env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase(),'소유자의 계정은 중지할 수 없습니다.',403);
  ensure(typeof data.active === 'boolean', '계정 상태를 확인하세요.');
  ensure(
    await first('SELECT id FROM members WHERE id=?', memberId),
    '계정을 찾을 수 없습니다.',
    404,
  );
  await database().batch([
    statement(
      'UPDATE members SET active=? WHERE id=?',
      data.active === true ? 1 : 0,
      memberId,
    ),
    statement(
      'INSERT INTO registration_events (id,userId,actorId,actorName,action,detail,createdAt) VALUES (?,?,?,?,?,?,?)',
      id(),
      memberId,
      member.id,
      member.name,
      data.active ? '계정 사용 재개' : '계정 사용 중지',
      '관리자가 계정 상태 변경',
      now(),
    ),
  ]);
  return { id: memberId };
}
