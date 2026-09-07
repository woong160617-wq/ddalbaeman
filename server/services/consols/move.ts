import type { Member } from '@/domain/types';
import { moveInput } from '@/domain/consols/validation';
import { admin } from '@/server/auth';
import { database, first, id, now, statement } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
import { prepareMove } from './move-preview';
import { orderGuard } from './common';
import { noticeStatements } from '../notices/generate';
export async function moveOrders(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const requestId = uuid(data.requestId),
    input = moveInput(data),
    payload = JSON.stringify(input);
  const prior = await first<{ payload: string; actorId: string }>(
    'SELECT payload,actorId FROM route_changes WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.payload === payload && prior.actorId === member.id,
      '다른 이월 요청에 사용된 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  const p = await prepareMove(member, input);
  ensure(
    data.previewToken === p.preview.token,
    '항편·오더·편성·정산 내역이 변경되었습니다. 이월 내용을 다시 확인하세요.',
    409,
  );
  const guard = orderGuard(
      p.orders,
      "COALESCE(c.status,'draft')<>'loaded' AND NOT EXISTS(SELECT 1 FROM measurement_reviews m WHERE m.orderId=o.id AND m.status='pending')",
    ),
    stamp = now();
  const groupSnapshot = JSON.stringify(
      p.groups.map((c) => ({ id: c.id, revision: c.revision })),
    ),
    ids = JSON.stringify(input.orderIds),
    groupIds = JSON.stringify(p.groups.map((c) => c.id));
  const rows = JSON.stringify(
    p.orders.map((o) => ({
      id: id(),
      orderId: o.id,
      reference: o.reference,
      oldDeadline: o.deadline,
      sourceConsol: o.consolNumber || '',
    })),
  );
  const gate = 'EXISTS(SELECT 1 FROM route_changes WHERE id=?)';
  const publicDetail =
    p.source.code + ' → ' + p.target.code + ' · ' + input.reason;
  let result;
  try {
    result = await database().batch([
      statement(
        `INSERT INTO route_changes (id,sourceFlightId,targetFlightId,sourceCode,targetCode,reason,actorId,actorName,payload,createdAt) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?) AND EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=? AND status='open' AND cutoffAt>?) AND NOT EXISTS(SELECT 1 FROM flight_masters WHERE flightId=? AND stage<>'registered') AND EXISTS(SELECT 1 FROM hubs WHERE id=? AND active=1) AND ${guard.sql} AND (SELECT count(*) FROM consols c JOIN json_each(?) j ON c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision'))=? AND NOT EXISTS(SELECT orderId FROM route_change_items WHERE orderId IN (SELECT value FROM json_each(?)) GROUP BY orderId HAVING count(*)>=100) AND COALESCE((SELECT revision FROM flight_capacity WHERE flightId=?),'')=?`,
        requestId,
        p.source.id,
        p.target.id,
        p.source.code,
        p.target.code,
        input.reason,
        member.id,
        member.name,
        payload,
        stamp,
        p.source.id,
        p.source.revision,
        p.target.id,
        p.target.revision,
        stamp,
        p.target.id,
        p.target.hubId,
        ...guard.values,
        groupSnapshot,
        p.groups.length,
        ids,
        p.target.id,
        p.preview.capacity.limit.revision,
      ),
      statement(
        `INSERT INTO route_change_items (id,changeId,orderId,reference,oldDeadline,newDeadline,sourceConsol,sourceMaster,targetMaster) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.orderId'),json_extract(value,'$.reference'),json_extract(value,'$.oldDeadline'),?,json_extract(value,'$.sourceConsol'),?,? FROM json_each(?) WHERE ${gate}`,
        requestId,
        p.target.cutoffAt,
        p.preview.sourceMaster,
        p.preview.targetMaster,
        rows,
        requestId,
      ),
      statement(
        `INSERT INTO order_routes (orderId,flightId,billingDeadline,revision,updatedAt) SELECT o.id,?,COALESCE(r.billingDeadline,o.deadline),?,? FROM orders o LEFT JOIN order_routes r ON r.orderId=o.id WHERE o.id IN (SELECT value FROM json_each(?)) AND ${gate} ON CONFLICT(orderId) DO UPDATE SET flightId=excluded.flightId,revision=excluded.revision,updatedAt=excluded.updatedAt`,
        p.target.id,
        requestId,
        stamp,
        ids,
        requestId,
      ),
      statement(
        `UPDATE orders SET deadline=?,lastMutation=?,updatedAt=? WHERE id IN (SELECT value FROM json_each(?)) AND ${gate}`,
        p.target.cutoffAt,
        requestId,
        stamp,
        ids,
        requestId,
      ),
      statement(
        `UPDATE consol_items SET activeKey=NULL,removedAt=?,removeReason=? WHERE activeKey IN (SELECT value FROM json_each(?)) AND ${gate}`,
        stamp,
        '항편 이월 · ' + publicDetail,
        ids,
        requestId,
      ),
      statement(
        `UPDATE consols SET status='draft',revision=?,updatedAt=? WHERE id IN (SELECT value FROM json_each(?)) AND ${gate}`,
        requestId,
        stamp,
        groupIds,
        requestId,
      ),
      ...p.groups.map((c) =>
        statement(
          `INSERT INTO consol_events (id,consolId,action,reason,actorId,actorName,payload,createdAt) SELECT ?,?,'이월 제외·편성 재개',?,?,?,?,? WHERE ${gate}`,
          id(),
          c.id,
          publicDetail,
          member.id,
          member.name,
          JSON.stringify({ changeId: requestId, orderIds: input.orderIds }),
          stamp,
          requestId,
        ),
      ),
      statement(
        `INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT lower(hex(randomblob(16))),o.id,?,'항편 이월',?,? FROM orders o WHERE o.id IN (SELECT value FROM json_each(?)) AND ${gate}`,
        member.name,
        publicDetail,
        stamp,
        ids,
        requestId,
      ),
      statement(
        `UPDATE flights SET revision=?,updatedAt=? WHERE id IN (?,?) AND ${gate}`,
        requestId,
        stamp,
        p.source.id,
        p.target.id,
        requestId,
      ),
      ...[p.source.id, p.target.id].map((fid) =>
        statement(
          `INSERT INTO flight_events (id,flightId,actorId,actorName,action,detail,createdAt) SELECT ?,?,?,?,'항편 이월',?,? WHERE ${gate}`,
          id(),
          fid,
          member.id,
          member.name,
          publicDetail + ' · ' + input.orderIds.length + '건',
          stamp,
          requestId,
        ),
      ),
      ...noticeStatements(p.target.id, 'issued', gate, [requestId]),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '동시에 처리 중인 이월 요청입니다. 새로고침하세요.', 409);
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '이월 중 항편·오더·콘솔 조건이 변경되었습니다. 다시 확인하세요.',
    409,
  );
  return { id: requestId };
}
