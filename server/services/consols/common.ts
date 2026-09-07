import type { Member } from '@/domain/types';
import type { Consol, ConsolOrder } from '@/domain/consols/types';
import type { Flight } from '@/domain/flights';
import { admin } from '@/server/auth';
import { all, first, statement } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
export async function getConsol(member: Member, id: string) {
  admin(member);
  const c = await first<Consol>('SELECT * FROM consols WHERE id=?', uuid(id));
  ensure(c, '콘솔을 찾을 수 없습니다.', 404);
  return c;
}
export async function getFlight(id: string) {
  const f = await first<Flight>('SELECT * FROM flights WHERE id=?', uuid(id));
  ensure(f, '항편을 찾을 수 없습니다.', 404);
  return f;
}
export const orderFrom =
  'orders o JOIN shipment_flights s ON s.orderId=o.id LEFT JOIN consol_items ci ON ci.activeKey=o.id LEFT JOIN consols c ON c.id=ci.consolId LEFT JOIN packings p ON p.orderId=o.id LEFT JOIN deliveries d ON d.orderId=o.id';
export const orderFields =
  "o.id,o.reference,o.merchantId,o.merchantName,o.boxes,o.weight,o.status,o.lastMutation,o.pickupAt,o.deadline,o.receivedCount,s.flightId,c.id consolId,c.number consolNumber,c.status consolStatus,p.revision packingRevision,d.orderId deliveryId,(SELECT count(*) FROM measurement_reviews m WHERE m.orderId=o.id AND m.status='pending') pendingMeasurement";
export async function selectedOrders(ids: string[]) {
  const rows = await all<ConsolOrder>(
    `SELECT ${orderFields} FROM ${orderFrom} WHERE o.id IN (SELECT value FROM json_each(?)) ORDER BY o.id`,
    JSON.stringify(ids),
  );
  ensure(rows.length === ids.length, '항편에 연결된 오더를 선택하세요.', 409);
  return rows;
}
export function orderGuard(rows: ConsolOrder[], extra = '1=1') {
  return {
    sql: `(SELECT count(*) FROM ${orderFrom} JOIN json_each(?) j ON o.id=json_extract(j.value,'$.id') AND o.lastMutation=json_extract(j.value,'$.lastMutation') AND s.flightId=json_extract(j.value,'$.flightId') AND COALESCE(ci.consolId,'')=COALESCE(json_extract(j.value,'$.consolId'),'') WHERE o.status!='cancelled' AND d.orderId IS NULL AND ${extra})=?`,
    values: [
      JSON.stringify(
        rows.map((o) => ({
          id: o.id,
          lastMutation: o.lastMutation,
          flightId: o.flightId,
          consolId: o.consolId,
        })),
      ),
      rows.length,
    ],
  };
}
export function audit(
  member: Member,
  cid: string,
  requestId: string,
  action: string,
  reason: string,
  payload: string,
  stamp: string,
  revision: string,
) {
  return statement(
    'INSERT INTO consol_events (id,consolId,action,reason,actorId,actorName,payload,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)',
    requestId,
    cid,
    action,
    reason,
    member.id,
    member.name,
    payload,
    stamp,
    cid,
    revision,
  );
}
export async function replay(
  member: Member,
  requestId: string,
  cid: string | undefined,
  payload: string,
) {
  const e = await first<{ consolId: string; payload: string; actorId: string }>(
    'SELECT * FROM consol_events WHERE id=?',
    requestId,
  );
  if (!e) return null;
  ensure(
    (!cid || e.consolId === cid) &&
      e.payload === payload &&
      e.actorId === member.id,
    '다른 작업에 사용된 요청 번호입니다.',
    409,
  );
  return { id: e.consolId };
}
export const editableFlight =
  "EXISTS(SELECT 1 FROM flights f WHERE f.id=consols.flightId AND f.status IN ('open','closed')) AND NOT EXISTS(SELECT 1 FROM flight_masters m WHERE m.flightId=consols.flightId AND m.stage<>'registered')";
