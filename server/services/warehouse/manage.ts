import type { Member } from '@/domain/types';
import type { WarehouseBin } from '@/domain/warehouse';
import { warehouseAccess, receivedBox } from './access';
import { all, database, first, id, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
export async function saveBin(m: Member, d: Record<string, unknown>) {
  warehouseAccess(m, true);
  const key = uuid(d.id || d.requestId),
    hubId = text(d.hubId, '입고지'),
    code = text(d.code, '선반 코드', 40).toUpperCase(),
    name = text(d.name, '위치 설명', 120),
    active = d.active === false ? 0 : 1;
  ensure(
    /^[A-Z0-9][A-Z0-9._/-]{0,39}$/.test(code),
    '선반 코드는 영문·숫자와 . _ / - 로 입력하세요.',
  );
  ensure(
    await first('SELECT id FROM hubs WHERE id=? AND active=1', hubId),
    '활성 입고지를 선택하세요.',
  );
  const prior = await first<WarehouseBin>(
    'SELECT * FROM warehouse_bins WHERE id=?',
    key,
  );
  if (prior && !d.id) {
    ensure(
      prior.hubId === hubId &&
        prior.code === code &&
        prior.name === name &&
        prior.active === active,
      '다른 선반에 사용한 요청입니다.',
      409,
    );
    return { id: key };
  }
  ensure(!d.id || prior, '선반을 찾을 수 없습니다.', 404);
  ensure(
    !prior || prior.hubId === hubId,
    '선반의 입고지는 변경할 수 없습니다.',
    409,
  );
  ensure(
    !prior || prior.revision === d.revision,
    '선반이 변경되었습니다. 새로고침하세요.',
    409,
  );
  ensure(
    active ||
      !(await first('SELECT id FROM warehouse_positions WHERE binId=?', key)),
    '박스를 다른 위치로 이동한 뒤 선반을 중지하세요.',
    409,
  );
  const revision = id();
  try {
    const r = prior
      ? await statement(
          'UPDATE warehouse_bins SET code=?,name=?,active=?,revision=?,updatedAt=? WHERE id=? AND revision=? AND NOT EXISTS(SELECT 1 FROM warehouse_stocktakes WHERE activeKey=?) AND (?=1 OR NOT EXISTS(SELECT 1 FROM warehouse_positions WHERE binId=?))',
          code,
          name,
          active,
          revision,
          now(),
          key,
          prior.revision,
          key,
          active,
          key,
        ).run()
      : await statement(
          'INSERT INTO warehouse_bins(id,hubId,code,name,qrToken,active,revision,updatedAt) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM warehouse_bins WHERE hubId=?)<500',
          key,
          hubId,
          code,
          name,
          id(),
          active,
          revision,
          now(),
          hubId,
        ).run();
    ensure(
      r.meta.changes === 1,
      '선반이 변경되었거나 실사 중입니다. 입고지당 선반은 500개까지 등록할 수 있습니다.',
      409,
    );
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '같은 입고지에 이미 등록된 선반 코드입니다.', 409);
    throw e;
  }
  return { id: key };
}
export async function moveBox(m: Member, d: Record<string, unknown>) {
  warehouseAccess(m, true);
  const key = uuid(d.requestId),
    action = text(d.action, '위치 작업'),
    code = text(d.code, '박스 QR', 1000),
    note = text(d.note, '이동 사유', 500),
    target = typeof d.binId === 'string' ? d.binId : '';
  ensure(action === 'place' || action === 'release', '위치 작업을 선택하세요.');
  const payload = JSON.stringify({ action, code, note, target });
  const replay = async () => {
    const event = await first<{
      actorId: string;
      payload: string;
      orderId: string;
    }>('SELECT * FROM warehouse_moves WHERE id=?', key);
    if (!event) return null;
    ensure(
      event.actorId === m.id && event.payload === payload,
      '다른 위치 작업에 사용한 요청입니다.',
      409,
    );
    return event;
  };
  const previous = await replay();
  if (previous) return { id: previous.orderId };
  const { order, parcel } = await receivedBox(code);
  const old = await first<{
    id: string;
    binId: string | null;
    revision: string;
  }>(
    'SELECT * FROM warehouse_positions WHERE orderId=? AND parcel=?',
    order.id,
    parcel,
  );
  let bin: WarehouseBin | null = null;
  if (action === 'place') {
    bin = await first<WarehouseBin>(
      'SELECT * FROM warehouse_bins WHERE id=? AND active=1',
      target,
    );
    ensure(
      bin && bin.hubId === order.hubId,
      '지정 입고지의 활성 선반을 선택하세요.',
      409,
    );
    ensure(
      !(await first(
        'SELECT id FROM receipt_items WHERE orderId=? AND parcel=?',
        order.id,
        parcel,
      )),
      '배송 완료된 박스는 다시 배치할 수 없습니다.',
      409,
    );
  } else ensure(old?.binId, '현재 선반에 배치된 박스가 아닙니다.', 409);
  const binId = bin?.id || null;
  ensure(
    action === 'release' || old?.binId !== binId,
    '이미 같은 선반에 배치된 박스입니다.',
    409,
  );
  const stamp = now();
  const r = await database().batch([
    statement(
      "INSERT INTO warehouse_positions(id,orderId,parcel,binId,placedAt,revision) SELECT ?,?,?,?,?,? WHERE coalesce((SELECT revision FROM warehouse_positions WHERE orderId=? AND parcel=?),'')=? AND NOT EXISTS(SELECT 1 FROM warehouse_stocktakes WHERE activeKey IN (?,?)) AND (? IS NULL OR EXISTS(SELECT 1 FROM warehouse_bins WHERE id=? AND active=1 AND revision=?)) ON CONFLICT(orderId,parcel) DO UPDATE SET binId=excluded.binId,placedAt=excluded.placedAt,revision=excluded.revision",
      old?.id || id(),
      order.id,
      parcel,
      binId,
      stamp,
      key,
      order.id,
      parcel,
      old?.revision || '',
      old?.binId || null,
      binId,
      binId,
      binId,
      bin?.revision || '',
    ),
    statement(
      'INSERT INTO warehouse_moves(id,orderId,parcel,fromBin,toBin,action,note,actorId,actorName,payload,createdAt) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM warehouse_positions WHERE orderId=? AND parcel=? AND revision=?) ON CONFLICT(id) DO NOTHING',
      key,
      order.id,
      parcel,
      old?.binId || null,
      binId,
      action,
      note,
      m.id,
      m.name,
      payload,
      stamp,
      order.id,
      parcel,
      key,
    ),
  ]);
  if (!r[0].meta.changes) {
    const event = await replay();
    ensure(
      event,
      '위치가 변경되었거나 해당 선반이 실사 중입니다. 다시 확인하세요.',
      409,
    );
  }
  return { id: order.id, parcel };
}
export async function locateBoxHistory(m:Member,d:Record<string,unknown>){warehouseAccess(m);return {id:(await receivedBox(d.code)).order.id};}
export async function movementHistory(m: Member, orderId: string,page=0) {
  warehouseAccess(m);
  ensure(Number.isInteger(page)&&page>=0&&page<100000,'페이지를 확인하세요.');
  return {
    rows: await all(
      'SELECT w.id,w.orderId,w.parcel,w.action,w.note,w.actorName,w.createdAt,a.code fromCode,b.code toCode FROM warehouse_moves w LEFT JOIN warehouse_bins a ON a.id=w.fromBin LEFT JOIN warehouse_bins b ON b.id=w.toBin WHERE w.orderId=? ORDER BY w.createdAt DESC,w.rowid DESC LIMIT 100 OFFSET ?',
      uuid(orderId),
      page*100,
    ),
  };
}
