import type { Member } from '@/domain/types';
import { admin } from '@/server/auth';
import { all, database, first, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
import { remeasure } from '@/domain/remeasurements/calculate';
import type { MeasurementRecord } from '@/domain/remeasurements/types';
import { measurementContext } from './query';
export async function proposeMeasurement(
  member: Member,
  orderId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const context = await measurementContext(member, orderId);
  const { order, booking, latest, current } = context;
  const reason = text(data.reason, '실측 정정 사유', 1000);
  const after = remeasure(booking, order.boxes, data);
  if (data.action === 'preview')
    return {
      before: current,
      after,
      delta: after.charge.amount - current.charge.amount,
      baseId: latest?.id || '',
      orderRevision: order.lastMutation,
    };
  const requestId = uuid(data.requestId);
  ensure(
    Array.isArray(data.evidenceIds) &&
      data.evidenceIds.length > 0 &&
      data.evidenceIds.length <= 5,
    '실측 사진 또는 계근표를 1~5개 첨부하세요.',
  );
  const evidenceIds = data.evidenceIds.map(uuid).sort();
  ensure(
    new Set(evidenceIds).size === evidenceIds.length,
    '증빙이 중복되었습니다.',
  );
  const previous = await first<MeasurementRecord>(
    'SELECT * FROM measurement_reviews WHERE id=?',
    requestId,
  );
  if (previous) {
    ensure(
      previous.orderId === orderId &&
        previous.createdBy === member.id &&
        previous.reason === reason &&
        previous.afterSnapshot === JSON.stringify(after) &&
        previous.evidenceIds === JSON.stringify(evidenceIds),
      '다른 실측 요청에 사용된 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  ensure(
    ['arrived', 'received'].includes(order.status),
    '창고 도착 또는 입고 완료된 오더에서 실측을 등록하세요.',
    409,
  );
  ensure(
    !(await first(
      "SELECT ci.id FROM consol_items ci JOIN consols c ON c.id=ci.consolId WHERE ci.activeKey=? AND c.status IN ('sealed','loaded')",
      orderId,
    )),
    '콘솔 편성을 재개한 뒤 실측을 정정하세요.',
    409,
  );
  ensure(
    data.baseId === (latest?.id || '') &&
      data.orderRevision === order.lastMutation &&
      data.expectedDelta === after.charge.amount - current.charge.amount,
    '오더 또는 실측 기준이 변경되었습니다. 차액을 다시 확인하세요.',
    409,
  );
  const evidence = await all(
    'SELECT id FROM measurement_files WHERE orderId=? AND id IN (SELECT value FROM json_each(?))',
    orderId,
    JSON.stringify(evidenceIds),
  );
  ensure(
    evidence.length === evidenceIds.length,
    '해당 오더의 실측 증빙을 선택하세요.',
  );
  const count = await first<{ n: number }>(
    'SELECT count(*) n FROM measurement_reviews WHERE orderId=?',
    orderId,
  );
  ensure(
    (count?.n || 0) < 100,
    '실측 변경 이력은 오더당 100회까지 보관할 수 있습니다.',
    422,
  );
  const stamp = now(),
    mutation = crypto.randomUUID();
  let result;
  try {
    result = await database().batch([
      statement(
        `INSERT INTO measurement_reviews (id,orderId,merchantId,currency,beforeSnapshot,afterSnapshot,evidenceIds,reason,delta,status,pendingKey,baseId,createdBy,createdName,createdAt) SELECT ?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=? AND NOT EXISTS(SELECT 1 FROM consol_items ci JOIN consols c ON c.id=ci.consolId WHERE ci.activeKey=orders.id AND c.status IN ('sealed','loaded'))) AND NOT EXISTS(SELECT 1 FROM measurement_reviews WHERE pendingKey=?) AND (SELECT count(*) FROM measurement_reviews WHERE orderId=?)<100`,
        requestId,
        orderId,
        order.merchantId,
        order.currency,
        JSON.stringify(current),
        JSON.stringify(after),
        JSON.stringify(evidenceIds),
        reason,
        after.charge.amount - current.charge.amount,
        orderId,
        latest?.id || '',
        member.id,
        member.name,
        stamp,
        orderId,
        order.lastMutation,
        orderId,
        orderId,
      ),
      statement(
        'UPDATE orders SET lastMutation=?,updatedAt=? WHERE id=? AND lastMutation=? AND EXISTS(SELECT 1 FROM measurement_reviews WHERE id=? AND createdAt=?)',
        mutation,
        stamp,
        orderId,
        order.lastMutation,
        requestId,
        stamp,
      ),
      statement(
        "INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,'창고 실측 승인 요청',?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)",
        crypto.randomUUID(),
        orderId,
        member.name,
        `${current.weight}kg → ${after.weight}kg · ${reason}`,
        stamp,
        orderId,
        mutation,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(
        false,
        '이미 처리 중인 실측 요청이 있습니다. 새로고침하세요.',
        409,
      );
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '오더가 변경되었거나 승인 대기 실측이 있습니다. 새로고침하세요.',
    409,
  );
  return { id: requestId };
}
