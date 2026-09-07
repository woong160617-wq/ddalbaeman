import type { Member, Partner, Order } from '@/domain/types';
import { parseQr } from '@/domain/orders';
import { ensure, text } from '@/domain/validation';
import { admin } from '@/server/auth';
import { database, first, id, now, statement } from '@/server/db';
import { trackingAccess, canDeliver, type StoredDelivery } from './access';
export async function assignDelivery(
  member: Member,
  orderId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const { order, delivery } = await trackingAccess(member, orderId),
    driverId = text(data.driverId, '최종 배송 담당자');
  ensure(
    order.receivedCount > 0 && !['issue', 'cancelled'].includes(order.status),
    '입고된 박스가 있는 오더에 최종 배송 담당자를 지정하세요.',
    409,
  );
  ensure(
    !delivery ||
      (delivery.status === 'assigned' && delivery.scannedCount === 0),
    '배송지 스캔 이후에는 담당자를 변경할 수 없습니다.',
    409,
  );
  ensure(
    (delivery?.revision || '') === (data.revision || ''),
    '배송 정보가 변경되었습니다. 새로고침하세요.',
    409,
  );
  const driver = await first<Partner>(
    "SELECT * FROM partners WHERE id=? AND kind='driver' AND active=1",
    driverId,
  );
  ensure(driver, '활성 기사 계정을 선택하세요.');
  const revision = id(),
    stamp = now();
  const r = await database().batch([
    statement(
      `INSERT INTO deliveries(orderId,driverId,driverName,status,scannedCount,recipientName,signatureKey,signatureType,signatureHash,revision,createdAt,updatedAt) SELECT ?,?,?,'assigned',0,'','','','',?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND receivedCount>0 AND status NOT IN ('issue','cancelled') AND lastMutation=?) AND EXISTS(SELECT 1 FROM partners WHERE id=? AND kind='driver' AND active=1) ON CONFLICT(orderId) DO UPDATE SET driverId=excluded.driverId,driverName=excluded.driverName,revision=excluded.revision,updatedAt=excluded.updatedAt WHERE deliveries.revision=? AND deliveries.status='assigned' AND deliveries.scannedCount=0`,
      orderId,
      driver.id,
      driver.name,
      revision,
      stamp,
      stamp,
      orderId,
      order.lastMutation,
      driver.id,
      delivery?.revision || '',
    ),
    statement(
      "INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,'최종 배송 배정',?,? WHERE EXISTS(SELECT 1 FROM deliveries WHERE orderId=? AND revision=?)",
      id(),
      orderId,
      member.name,
      driver.name,
      stamp,
      orderId,
      revision,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '오더 또는 배송 담당 정보가 변경되었습니다.',
    409,
  );
  return { id: orderId };
}
export async function scanDestination(
  member: Member,
  data: Record<string, unknown>,
) {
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
  const delivery = await first<StoredDelivery>(
    'SELECT * FROM deliveries WHERE orderId=?',
    order.id,
  );
  ensure(
    delivery && canDeliver(member, delivery),
    '관리자 또는 지정된 최종 배송 담당자만 스캔할 수 있습니다.',
    403,
  );
  ensure(
    !['issue', 'cancelled'].includes(order.status) &&
      !!(await first(
        "SELECT id FROM scans WHERE orderId=? AND stage='receive' AND parcel=?",
        order.id,
        qr.parcel,
      )),
    '입고가 확인된 박스만 배송지에서 스캔할 수 있습니다.',
    409,
  );
  const existing = await first(
    'SELECT id FROM delivery_scans WHERE orderId=? AND parcel=?',
    order.id,
    qr.parcel,
  );
  if (existing)
    return {
      id: order.id,
      duplicate: true,
      message: '이미 배송지에서 확인한 박스입니다.',
    };
  ensure(delivery.status !== 'delivered', '이미 배송 완료된 오더입니다.', 409);
  const scanId = id(),
    stamp = now(),
    revision = id();
  const r = await database().batch([
    statement(
      "INSERT OR IGNORE INTO delivery_scans(id,orderId,parcel,actorId,createdAt) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM deliveries d JOIN orders o ON o.id=d.orderId WHERE d.orderId=? AND d.driverId=? AND d.status IN ('assigned','in_transit') AND o.status NOT IN ('issue','cancelled')) AND EXISTS(SELECT 1 FROM scans WHERE orderId=? AND stage='receive' AND parcel=?)",
      scanId,
      order.id,
      qr.parcel,
      member.id,
      stamp,
      order.id,
      delivery.driverId,
      order.id,
      qr.parcel,
    ),
    statement(
      "UPDATE deliveries SET scannedCount=(SELECT COUNT(*) FROM delivery_scans WHERE orderId=?),status='in_transit',updatedAt=?,revision=? WHERE orderId=? AND EXISTS(SELECT 1 FROM delivery_scans WHERE id=?)",
      order.id,
      stamp,
      revision,
      order.id,
      scanId,
    ),
    statement(
      "INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,'배송지 박스 확인',?,? WHERE EXISTS(SELECT 1 FROM delivery_scans WHERE id=?)",
      id(),
      order.id,
      member.name,
      `${qr.parcel}/${order.boxes}번 박스`,
      stamp,
      scanId,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '배송 담당자가 변경되었거나 다른 요청에서 처리했습니다.',
    409,
  );
  return {
    id: order.id,
    duplicate: false,
    message: `${qr.parcel}번 배송지 확인 · 전체 스캔 후 수취인 서명으로 완료하세요.`,
  };
}
