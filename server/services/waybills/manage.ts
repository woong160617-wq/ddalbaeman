import type { Member, Order } from '@/domain/types';
import type { WaybillDetail, WaybillFields } from '@/domain/waybills/types';
import { waybillFields } from '@/domain/waybills/validation';
import { ensure, text, uuid } from '@/domain/validation';
import { ownOrder } from '@/server/auth';
import { all, database, first, now, statement } from '@/server/db';
import { digest } from '../packing/files';
type Revision = {
  id: string;
  orderId: string;
  documentJson: string;
  requestHash: string;
  actorName: string;
  createdAt: string;
  reason: string;
};
export async function waybillOrder(member: Member, id: string) {
  const order = await first<Order>('SELECT * FROM orders WHERE id=?', id);
  ensure(order, '오더를 찾을 수 없습니다.', 404);
  ownOrder(member, order);
  return order;
}
export const editableWaybill =
  "o.status IN ('pending','assigned','picked_up','arrived','issue') AND o.receivedCount=0 AND NOT EXISTS(SELECT 1 FROM deliveries WHERE orderId=o.id) AND NOT EXISTS(SELECT 1 FROM shipment_flights b JOIN flights f ON f.id=b.flightId WHERE b.orderId=o.id AND f.status IN ('departed','cancelled'))";
async function current(id: string) {
  return first<Revision>(
    'SELECT r.* FROM waybills w JOIN waybill_revisions r ON r.id=w.revision WHERE w.orderId=?',
    id,
  );
}
export async function waybillDetail(
  member: Member,
  id: string,
): Promise<WaybillDetail> {
  const order = await waybillOrder(member, id);
  const [saved, editable, history, flight, hub] = await Promise.all([
    current(id),
    first(`SELECT 1 FROM orders o WHERE o.id=? AND ${editableWaybill}`, id),
    all<Revision>(
      'SELECT id,actorName,createdAt,reason FROM waybill_revisions WHERE orderId=? ORDER BY createdAt DESC,id LIMIT 10',
      id,
    ),
    first<{ code: string; origin: string; destination: string }>(
      'SELECT f.code,f.origin,f.destination FROM flights f JOIN shipment_flights b ON b.flightId=f.id WHERE b.orderId=?',
      id,
    ),
    first<{ name: string }>('SELECT name FROM hubs WHERE id=?', order.hubId),
  ]);
  return {
    orderId: id,
    reference: order.reference,
    qrToken: order.qrToken,
    boxes: order.boxes,
    weight: order.weight,
    flightCode: flight?.code || '',
    route: flight ? `${flight.origin} → ${flight.destination}` : '',
    hubName: hub?.name || '',
    fields: saved
      ? (JSON.parse(saved.documentJson) as WaybillFields)
      : {
          senderName: order.merchantName,
          senderAddress: order.pickupAddress,
          senderPhone: order.pickupPhone,
          recipientName: order.customerName,
          recipientAddress: order.customerAddress,
          recipientPhone: order.customerPhone,
          goods: order.items,
          quantity: editable ? 0 : order.boxes,
          unit: editable ? 'PCS' : 'BOX',
        },
    revision: saved?.id || '',
    lastMutation: order.lastMutation,
    issuedAt: saved?.createdAt || '',
    canEdit: !!editable,
    legacy: !saved && !editable && order.status !== 'cancelled',
    status: order.status,
    history: history.map(({ id, actorName, createdAt, reason }) => ({
      id,
      actorName,
      createdAt,
      reason,
    })),
  };
}
export async function saveWaybill(
  member: Member,
  id: string,
  data: Record<string, unknown>,
) {
  const order = await waybillOrder(member, id),
    fields = waybillFields(data),
    requestId = uuid(data.requestId),
    revision = text(data.revision ?? '', '발행 버전', 50, false),
    lastMutation = text(data.lastMutation, '오더 상태', 50),
    reason = text(data.reason ?? '', '수정 사유', 300, false),
    documentJson = JSON.stringify(fields),
    requestHash = await digest(
      JSON.stringify({ id, fields, revision, lastMutation, reason }),
    );
  const prior = await first<Revision>(
    'SELECT * FROM waybill_revisions WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.orderId === id && prior.requestHash === requestHash,
      '다른 발행에 사용한 요청 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  const saved = await current(id);
  ensure(
    (saved?.id || '') === revision && order.lastMutation === lastMutation,
    '오더 또는 B/L이 변경되었습니다. 최신 정보를 다시 확인하세요.',
    409,
  );
  if (saved) ensure(!!reason, 'B/L 수정 사유를 입력하세요.');
  const stamp = now(),
    attemptId = crypto.randomUUID();
  try {
    const results = await database().batch([
      statement(
        `INSERT INTO waybill_revisions(id,orderId,documentJson,requestHash,actorId,actorName,createdAt,reason,attemptId) SELECT ?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT revision FROM waybills WHERE orderId=?),'')=? AND EXISTS(SELECT 1 FROM orders o WHERE o.id=? AND o.lastMutation=? AND ${editableWaybill})`,
        requestId,
        id,
        documentJson,
        requestHash,
        member.id,
        member.name,
        stamp,
        reason,
        attemptId,
        id,
        revision,
        id,
        lastMutation,
      ),
      statement(
        'INSERT INTO waybills(orderId,revision) SELECT ?,? WHERE EXISTS(SELECT 1 FROM waybill_revisions WHERE id=? AND attemptId=?) ON CONFLICT(orderId) DO UPDATE SET revision=excluded.revision',
        id,
        requestId,
        requestId,
        attemptId,
      ),
      statement(
        'UPDATE orders SET customerName=?,customerPhone=?,customerAddress=?,pickupAddress=?,pickupPhone=?,items=?,lastMutation=?,updatedAt=? WHERE id=? AND EXISTS(SELECT 1 FROM waybill_revisions WHERE id=? AND attemptId=?)',
        fields.recipientName,
        fields.recipientPhone,
        fields.recipientAddress,
        fields.senderAddress,
        fields.senderPhone,
        fields.goods,
        requestId,
        stamp,
        id,
        requestId,
        attemptId,
      ),
      statement(
        "INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,'스티커 B/L 발행',?,? WHERE EXISTS(SELECT 1 FROM waybill_revisions WHERE id=? AND attemptId=?)",
        crypto.randomUUID(),
        id,
        member.name,
        `${fields.quantity} ${fields.unit}${reason ? ' · ' + reason : ''}`,
        stamp,
        requestId,
        attemptId,
      ),
    ]);
    ensure(
      results[0].meta.changes === 1,
      '입고 시작 또는 항편 출발 이후에는 B/L 내용을 바꿀 수 없습니다. 오더 상태를 다시 확인하세요.',
      409,
    );
  } catch (e) {
    const row = await first<Revision>(
      'SELECT * FROM waybill_revisions WHERE id=?',
      requestId,
    );
    if (row?.requestHash === requestHash) return { id: requestId };
    ensure(!row, '다른 발행에 사용한 요청 번호입니다.', 409);
    throw e;
  }
  return { id: requestId };
}
