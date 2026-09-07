import type { Member } from '@/domain/types';
import { admin } from '../auth';
import { ensure } from '@/domain/validation';
import { database, first, id, now, statement } from '../db';
export async function seedDemo(member: Member) {
  admin(member);
  ensure(
    !(await first('SELECT id FROM orders LIMIT 1')) &&
      !(await first('SELECT id FROM partners LIMIT 1')) &&
      !(await first('SELECT id FROM hubs LIMIT 1')),
    '예시 데이터는 비어 있는 업무 공간에만 추가할 수 있습니다.',
  );
  const hubA = id(),
    hubB = id(),
    merchantA = id(),
    merchantB = id(),
    driverA = id(),
    driverB = id(),
    stamp = now();
  const sql = [];
  for (const [hubId, name, address, cutoff] of [
    [hubA, '인천 공항 입고센터', '인천 중구 공항동로 · 예시 주소', '22:00'],
    [hubB, '평택 해운 입고센터', '경기 평택시 포승읍 · 예시 주소', '20:00'],
  ])
    sql.push(
      statement(
        'INSERT INTO hubs (id,name,company,address,phone,cutoff,timezone,active) VALUES (?,?,?,?,?,?,?,1)',
        hubId,
        name,
        '예시 특송',
        address,
        '01000000000',
        cutoff,
        'Asia/Seoul',
      ),
    );
  for (const [partnerId, kind, name, hubId, address] of [
    [
      merchantA,
      'merchant',
      '샘플 · 오름팩토리',
      hubA,
      '서울 성동구 성수동 · 예시 주소',
    ],
    [
      merchantB,
      'merchant',
      '샘플 · 모노스튜디오',
      hubB,
      '경기 부천시 원미구 · 예시 주소',
    ],
    [driverA, 'driver', '샘플 · 김민수 기사', hubA, ''],
    [driverB, 'driver', '샘플 · 이준호 기사', hubB, ''],
  ])
    sql.push(
      statement(
        'INSERT INTO partners (id,kind,name,phone,address,hubId,vehicle,capacity,available,active) VALUES (?,?,?,?,?,?,?,100,1,1)',
        partnerId,
        kind,
        name,
        '01000000000',
        address,
        hubId,
        kind === 'driver' ? '1톤 탑차' : '',
      ),
    );
  for (let n = 0; n < 8; n++) {
    const oid = id(),
      mid = n % 2 ? merchantB : merchantA,
      hid = n % 2 ? hubB : hubA,
      did = n % 2 ? driverB : driverA,
      boxes = 3 + n,
      status =
        n < 3
          ? 'pending'
          : n < 5
            ? 'assigned'
            : n < 7
              ? 'picked_up'
              : 'received';
    sql.push(
      statement(
        'INSERT INTO orders (id,reference,merchantId,merchantName,customerName,customerPhone,customerAddress,pickupAddress,pickupPhone,hubId,driverId,status,boxes,weight,items,notes,deadline,pickupAt,fee,qrToken,createdAt,updatedAt,pickedCount,receivedCount,issue,lastMutation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        oid,
        `DEMO-${n + 1}`,
        mid,
        n % 2 ? '샘플 · 모노스튜디오' : '샘플 · 오름팩토리',
        `예시 고객 ${n + 1}`,
        '01000000000',
        '예시 고객 주소',
        n % 2
          ? '경기 부천시 원미구 · 예시 주소'
          : '서울 성동구 성수동 · 예시 주소',
        '01000000000',
        hid,
        n < 3 ? null : did,
        status,
        boxes,
        boxes * 2.5,
        ['의류 · 잡화', '생활용품', '패션 부자재'][n % 3],
        '기능 확인을 위한 가상 주문입니다.',
        new Date(Date.now() + (n + 1) * 3600000).toISOString(),
        new Date(Date.now() - 3600000).toISOString(),
        35000 + n * 2000,
        id(),
        stamp,
        stamp,
        n >= 5 ? boxes : 0,
        n === 7 ? boxes : 0,
        '',
        id(),
      ),
    );
    sql.push(
      statement(
        'INSERT INTO events (id,orderId,actorName,action,detail,createdAt) VALUES (?,?,?,?,?,?)',
        id(),
        oid,
        member.name,
        '예시 오더 생성',
        '실제 운송 요청이 아닌 가상 데이터',
        stamp,
      ),
    );
    if (n >= 5)
      for (let p = 1; p <= boxes; p++) {
        sql.push(
          statement(
            'INSERT INTO scans (id,orderId,stage,parcel,actorId,createdAt) VALUES (?,?,?,?,?,?)',
            id(),
            oid,
            'pickup',
            p,
            member.id,
            stamp,
          ),
        );
        if (n === 7)
          sql.push(
            statement(
              'INSERT INTO scans (id,orderId,stage,parcel,actorId,createdAt) VALUES (?,?,?,?,?,?)',
              id(),
              oid,
              'receive',
              p,
              member.id,
              stamp,
            ),
          );
      }
  }
  await database().batch(sql);
  return { ok: true };
}
