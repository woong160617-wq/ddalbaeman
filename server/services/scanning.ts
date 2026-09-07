import type { Member, Order } from '@/domain/types';
import {staffTask} from '@/domain/staff';
import { parseQr } from '@/domain/orders';
import { ensure, text } from '@/domain/validation';
import { admin, canOperate } from '../auth';
import { database, first, id, now, statement } from '../db';
import { scanDestination } from './tracking/delivery';
export async function scanParcel(
  member: Member,
  data: Record<string, unknown>,
) {
  ensure(staffTask(member,data.stage==='receive'?['warehouse']:['warehouse','dispatch']),'담당 업무 권한이 없습니다.',403);
  if (data.stage === 'destination') return scanDestination(member, data);
  let qr;
  try {
    qr = parseQr(text(data.code, 'QR 코드', 1000));
  } catch {
    ensure(false, '딸배맨 박스 QR 코드가 아닙니다.');
  }
  const order = await first<Order>(
    'SELECT * FROM orders WHERE qrToken=?',
    qr.token,
  );
  ensure(order && qr.parcel <= order.boxes, '등록되지 않은 박스입니다.', 404);
  const stage = data.stage;
  ensure(stage === 'pickup' || stage === 'receive', '스캔 작업을 선택하세요.');
  if (stage === 'pickup') canOperate(member, order);
  else {
    admin(member);
    ensure(
      data.hubId === order.hubId,
      '이 박스의 지정 입고지와 현재 입고지가 다릅니다.',
    );
  }
  const existing = await first(
    'SELECT id FROM scans WHERE orderId=? AND stage=? AND parcel=?',
    order.id,
    stage,
    qr.parcel,
  );
  if (existing)
    return {
      id: order.id,
      duplicate: true,
      message: '이미 처리한 박스입니다.',
    };
  if (stage === 'pickup') {
    canOperate(member, order);
    ensure(
      order.status === 'assigned' || order.status === 'picked_up',
      '배차된 오더만 인수할 수 있습니다.',
    );
    ensure(order.pickupAt <= now(), '아직 픽업 준비시간 전입니다.');
  } else {
    admin(member);
    ensure(
      data.hubId === order.hubId,
      '이 박스의 지정 입고지와 현재 입고지가 다릅니다.',
    );
    ensure(
      ['assigned', 'picked_up', 'arrived', 'received'].includes(order.status) &&
        !!(await first(
          "SELECT id FROM scans WHERE orderId=? AND stage='pickup' AND parcel=?",
          order.id,
          qr.parcel,
        )),
      '기사 인수가 확인된 박스만 입고할 수 있습니다.',
    );
  }
  const scanId = id(),
    stamp = now();
  const allowed =
    stage === 'pickup'
      ? "'assigned','picked_up'"
      : "'assigned','picked_up','arrived'";
  const countField = stage === 'pickup' ? 'pickedCount' : 'receivedCount',
    nextStatus = stage === 'pickup' ? 'picked_up' : 'received';
  const result = await database().batch([
    statement(
      `INSERT OR IGNORE INTO scans (id,orderId,stage,parcel,actorId,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM orders WHERE id=? AND status IN (${allowed}) AND driverId IS ?) ${stage === 'receive' ? "AND EXISTS(SELECT 1 FROM scans WHERE orderId=? AND stage='pickup' AND parcel=?)" : ''}`,
      scanId,
      order.id,
      stage,
      qr.parcel,
      member.id,
      stamp,
      order.id,
      order.driverId,
      ...(stage === 'receive' ? [order.id, qr.parcel] : []),
    ),
    statement(
      'INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM scans WHERE id=?)',
      id(),
      order.id,
      member.name,
      stage === 'pickup' ? '박스 인수' : '박스 입고',
      `${qr.parcel}/${order.boxes}번 박스`,
      stamp,
      scanId,
    ),
    statement(
      `UPDATE orders SET ${countField}=(SELECT COUNT(*) FROM scans WHERE orderId=? AND stage=?),status=CASE WHEN (SELECT COUNT(*) FROM scans WHERE orderId=? AND stage=?)=boxes THEN ? ELSE status END,updatedAt=?,lastMutation=? WHERE id=? AND EXISTS (SELECT 1 FROM scans WHERE id=?)`,
      order.id,
      stage,
      order.id,
      stage,
      nextStatus,
      stamp,
      id(),
      order.id,
      scanId,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '다른 사용자가 먼저 처리했거나 오더 상태가 바뀌었습니다. 다시 조회하세요.',
    409,
  );
  return {
    id: order.id,
    duplicate: false,
    message: `${qr.parcel}번 박스 ${stage === 'pickup' ? '인수' : '입고'} 완료`,
  };
}
