import type { Member } from '@/domain/types';
import { warehouseAccess, receivedBox } from './access';
import { database, first, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
export async function startStocktake(m: Member, d: Record<string, unknown>) {
  warehouseAccess(m, true);
  const key = uuid(d.requestId),
    binId = uuid(d.binId),
    note = text(d.note, '실사 사유', 500);
  const prior = await first<{ binId: string; createdBy: string; note: string }>(
    'SELECT * FROM warehouse_stocktakes WHERE id=?',
    key,
  );
  if (prior) {
    ensure(
      prior.binId === binId && prior.createdBy === m.id && prior.note === note,
      '다른 실사에 사용한 요청입니다.',
      409,
    );
    return { id: key };
  }
  ensure(
    await first('SELECT id FROM warehouse_bins WHERE id=? AND active=1', binId),
    '활성 선반을 선택하세요.',
  );
  ensure(
    (await first<{ n: number }>(
      'SELECT count(*) n FROM warehouse_positions WHERE binId=?',
      binId,
    ))!.n <= 4900,
    '선반당 실사는 4,900박스까지 시작할 수 있습니다. 선반을 나누어 배치하세요.',
  );
  try {
    const result = await database().batch([
      statement(
        'INSERT INTO warehouse_stocktakes(id,binId,activeKey,note,createdBy,createdName,createdAt) SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM warehouse_positions WHERE binId=?)<=4900 AND EXISTS(SELECT 1 FROM warehouse_bins WHERE id=? AND active=1)',
        key,
        binId,
        binId,
        note,
        m.id,
        m.name,
        now(),
        binId,
        binId,
      ),
      statement(
        "INSERT INTO warehouse_stocktake_items(id,stocktakeId,orderId,reference,parcel,expected) SELECT ?||':'||p.id,?,p.orderId,o.reference,p.parcel,1 FROM warehouse_positions p JOIN orders o ON o.id=p.orderId WHERE p.binId=? AND EXISTS(SELECT 1 FROM warehouse_stocktakes WHERE id=?)",
        key,
        key,
        binId,
        key,
      ),
    ]);
    ensure(
      result[0].meta.changes === 1,
      '선반 상태 또는 박스 수가 변경되었습니다. 새로고침하세요.',
      409,
    );
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '해당 선반에서 이미 진행 중인 실사가 있습니다.', 409);
    throw e;
  }
  return { id: key };
}
export async function scanStocktake(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  warehouseAccess(m, true);
  uuid(key);
  const c = await first<{ status: string; hubId: string }>(
    'SELECT c.status,b.hubId FROM warehouse_stocktakes c JOIN warehouse_bins b ON b.id=c.binId WHERE c.id=?',
    key,
  );
  ensure(c?.status === 'open', '진행 중인 실사를 선택하세요.', 409);
  const { order, parcel } = await receivedBox(d.code);
  ensure(order.hubId === c.hubId, '다른 입고지의 박스입니다.', 409);
  const old = await first<{ seen: number }>(
    'SELECT seen FROM warehouse_stocktake_items WHERE stocktakeId=? AND orderId=? AND parcel=?',
    key,
    order.id,
    parcel,
  );
  if (old?.seen) return { id: key, duplicate: true };
  const result = old
    ? await statement(
        "UPDATE warehouse_stocktake_items SET seen=1,seenBy=?,seenAt=? WHERE stocktakeId=? AND orderId=? AND parcel=? AND seen=0 AND EXISTS(SELECT 1 FROM warehouse_stocktakes WHERE id=? AND status='open')",
        m.name,
        now(),
        key,
        order.id,
        parcel,
        key,
      ).run()
    : await statement(
        "INSERT INTO warehouse_stocktake_items(id,stocktakeId,orderId,reference,parcel,expected,seen,seenBy,seenAt) SELECT ?,?,?,?,?,0,1,?,? WHERE EXISTS(SELECT 1 FROM warehouse_stocktakes WHERE id=? AND status='open') AND (SELECT count(*) FROM warehouse_stocktake_items WHERE stocktakeId=?)<5000 ON CONFLICT(stocktakeId,orderId,parcel) DO NOTHING",
        key + ':' + order.id + ':' + parcel,
        key,
        order.id,
        order.reference,
        parcel,
        m.name,
        now(),
        key,
        key,
      ).run();
  if (!result.meta.changes)
    ensure(
      (
        await first<{ seen: number }>(
          'SELECT seen FROM warehouse_stocktake_items WHERE stocktakeId=? AND orderId=? AND parcel=?',
          key,
          order.id,
          parcel,
        )
      )?.seen,
      '실사가 마감되었거나 5,000박스 한도에 도달했습니다.',
      409,
    );
  return { id: key };
}
export async function closeStocktake(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  warehouseAccess(m, true);
  uuid(key);
  const note = text(d.note, '실사 마감 사유', 1000);
  const c = await first<{
    status: string;
    closedBy: string;
    closeNote: string;
  }>('SELECT * FROM warehouse_stocktakes WHERE id=?', key);
  ensure(c, '실사를 찾을 수 없습니다.', 404);
  if (c.status === 'closed') {
    ensure(
      c.closedBy === m.id && c.closeNote === note,
      '이미 마감한 실사입니다.',
      409,
    );
    return { id: key };
  }
  const r = await statement(
    "UPDATE warehouse_stocktakes SET status='closed',activeKey=NULL,closedBy=?,closedName=?,closedAt=?,closeNote=? WHERE id=? AND status='open'",
    m.id,
    m.name,
    now(),
    note,
    key,
  ).run();
  ensure(r.meta.changes === 1, '이미 마감한 실사입니다.', 409);
  return { id: key };
}
