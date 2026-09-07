import type { Member } from '@/domain/types';
import type { Consol } from '@/domain/consols/types';
import { consolInput, orderSelection } from '@/domain/consols/validation';
import { admin } from '@/server/auth';
import { database, all, id, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
import {
  getConsol,
  getFlight,
  selectedOrders,
  orderGuard,
  audit,
  replay,
  editableFlight,
} from './common';
export async function createConsol(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const input = consolInput(data),
    requestId = uuid(data.requestId),
    payload = JSON.stringify(input);
  const prior = await replay(member, requestId, undefined, payload);
  if (prior) return prior;
  const f = await getFlight(input.flightId);
  ensure(
    ['open', 'closed'].includes(f.status),
    '출발 전 항편에 콘솔을 편성하세요.',
    409,
  );
  const stamp = now(),
    revision = id();
  let result;
  try {
    result = await database().batch([
      statement(
        "INSERT INTO consols (id,number,flightId,provider,note,status,revision,createdAt,updatedAt) SELECT ?,?,?,?,?,'draft',?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=? AND status IN ('open','closed')) AND NOT EXISTS(SELECT 1 FROM flight_masters WHERE flightId=? AND stage<>'registered')",
        requestId,
        input.number,
        input.flightId,
        input.provider,
        input.note,
        revision,
        stamp,
        stamp,
        f.id,
        f.revision,
        f.id,
      ),
      audit(
        member,
        requestId,
        requestId,
        '콘솔 생성',
        '편성 시작',
        payload,
        stamp,
        revision,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '이미 등록된 콘솔 번호 또는 처리 중인 요청입니다.', 409);
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '항편이 변경되었습니다. 다시 확인하세요.',
    409,
  );
  return { id: requestId };
}
export async function editMembers(
  member: Member,
  cid: string,
  data: Record<string, unknown>,
) {
  const c = await getConsol(member, cid),
    action = text(data.action, '작업'),
    ids = orderSelection(data.orderIds),
    reason = text(data.reason, '편성 변경 사유', 1000),
    requestId = uuid(data.requestId),
    payload = JSON.stringify({ action, ids, reason });
  const prior = await replay(member, requestId, cid, payload);
  if (prior) return prior;
  ensure(['add', 'remove'].includes(action), '편성 작업을 확인하세요.');
  ensure(
    c.status === 'draft' && data.revision === c.revision,
    '편성 중인 최신 콘솔에서 변경하세요.',
    409,
  );
  const rows = await selectedOrders(ids);
  ensure(
    rows.every(
      (o) =>
        o.flightId === c.flightId &&
        o.status !== 'cancelled' &&
        !o.deliveryId &&
        (action === 'add' ? !o.consolId : o.consolId === c.id),
    ),
    '같은 항편의 배정 가능한 오더를 선택하세요. 다른 콘솔·배송 업무에 연결된 오더는 추가할 수 없습니다.',
    409,
  );
  const guard = orderGuard(rows),
    revision = id(),
    stamp = now();
  const itemJson = JSON.stringify(
    rows.map((o) => ({
      id: id(),
      orderId: o.id,
      reference: o.reference,
      merchantName: o.merchantName,
      boxes: o.boxes,
      weight: o.weight,
    })),
  );
  let result;
  try {
    result = await database().batch([
      statement(
        `UPDATE consols SET revision=?,updatedAt=? WHERE id=? AND revision=? AND status='draft' AND ${editableFlight} AND ${guard.sql} ${action === 'add' ? 'AND (SELECT count(*) FROM consol_items WHERE consolId=consols.id AND activeKey IS NOT NULL)+?<=100' : ''}`,
        revision,
        stamp,
        c.id,
        c.revision,
        ...guard.values,
        ...(action === 'add' ? [rows.length] : []),
      ),
      action === 'add'
        ? statement(
            `INSERT INTO consol_items (id,consolId,orderId,activeKey,reference,merchantName,boxes,weight,createdAt) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.orderId'),json_extract(value,'$.orderId'),json_extract(value,'$.reference'),json_extract(value,'$.merchantName'),json_extract(value,'$.boxes'),json_extract(value,'$.weight'),? FROM json_each(?) WHERE EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)`,
            c.id,
            stamp,
            itemJson,
            c.id,
            revision,
          )
        : statement(
            'UPDATE consol_items SET activeKey=NULL,removedAt=?,removeReason=? WHERE consolId=? AND activeKey IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)',
            stamp,
            reason,
            c.id,
            JSON.stringify(ids),
            c.id,
            revision,
          ),
      statement(
        'UPDATE orders SET lastMutation=?,updatedAt=? WHERE id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)',
        revision,
        stamp,
        JSON.stringify(ids),
        c.id,
        revision,
      ),
      audit(
        member,
        c.id,
        requestId,
        action === 'add' ? '하우스 추가' : '하우스 제외',
        reason,
        payload,
        stamp,
        revision,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '다른 콘솔에서 이미 편성했거나 처리 중입니다.', 409);
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '콘솔·오더가 변경되었거나 100건 한도를 넘었습니다. 새로고침하세요.',
    409,
  );
  return { id: c.id };
}
export async function changeStatus(
  member: Member,
  cid: string,
  data: Record<string, unknown>,
) {
  const c = await getConsol(member, cid),
    action = text(data.action, '작업'),
    reason = text(data.reason, '처리 사유', 1000),
    requestId = uuid(data.requestId),
    payload = JSON.stringify({
      action,
      reason,
      offloadConfirmed: data.offloadConfirmed === true,
    });
  const prior = await replay(member, requestId, cid, payload);
  if (prior) return prior;
  const transitions: Record<
    string,
    { from: string; to: Consol['status']; label: string }
  > = {
    seal: { from: 'draft', to: 'sealed', label: '편성 확정' },
    reopen: { from: 'sealed', to: 'draft', label: '편성 재개' },
    load: { from: 'sealed', to: 'loaded', label: '탑재 확인' },
    offload: { from: 'loaded', to: 'draft', label: '미탑재·하기 확인' },
    void: { from: 'draft', to: 'void', label: '콘솔 취소' },
  };
  const t = transitions[action];
  ensure(t, '지원하지 않는 작업입니다.');
  ensure(
    c.status === t.from && data.revision === c.revision,
    '콘솔 상태가 변경되었습니다. 새로고침하세요.',
    409,
  );
  if (action === 'offload')
    ensure(
      data.offloadConfirmed === true,
      '화물이 실제 출발지에 남아 있거나 하기되었는지 확인하세요.',
    );
  const items = await all<{ orderId: string }>(
    'SELECT orderId FROM consol_items WHERE consolId=? AND activeKey IS NOT NULL',
    c.id,
  );
  const rows = items.length
    ? await selectedOrders(items.map((i) => i.orderId))
    : [];
  if (['seal', 'load'].includes(action))
    ensure(
      rows.length &&
        rows.every(
          (o) =>
            o.status === 'received' &&
            o.receivedCount === o.boxes &&
            o.packingRevision &&
            !o.deliveryId &&
            !o.pendingMeasurement,
        ),
      '전체 입고·패킹 등록·실측 승인을 완료한 오더만 편성을 확정하거나 탑재할 수 있습니다.',
      409,
    );
  const guard = orderGuard(
    rows,
    ['seal', 'load'].includes(action)
      ? "o.status='received' AND o.receivedCount=o.boxes AND p.revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM measurement_reviews m WHERE m.orderId=o.id AND m.status='pending')"
      : '1=1',
  );
  // Offload is an explicit correction even after source departure; it never rewinds master tracking.
  const condition = ['offload', 'void'].includes(action)
    ? '1=1'
    : editableFlight;
  const stamp = now(),
    revision = id();
  const result = await database().batch([
    statement(
      `UPDATE consols SET status=?,revision=?,updatedAt=? WHERE id=? AND revision=? AND status=? AND ${condition} AND ${guard.sql} AND (SELECT count(*) FROM consol_items WHERE consolId=consols.id AND activeKey IS NOT NULL)=? ${action === 'load' ? 'AND NOT EXISTS(SELECT 1 FROM consol_items i JOIN packings p ON p.orderId=i.orderId WHERE i.consolId=consols.id AND i.activeKey IS NOT NULL AND p.revision<>i.packingRevision)' : ''}`,
      t.to,
      revision,
      stamp,
      c.id,
      c.revision,
      t.from,
      ...guard.values,
      rows.length,
    ),
    ...(action === 'seal'
      ? [
          statement(
            'UPDATE consol_items SET packingRevision=(SELECT revision FROM packings WHERE orderId=consol_items.orderId) WHERE consolId=? AND activeKey IS NOT NULL AND EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)',
            c.id,
            c.id,
            revision,
          ),
        ]
      : []),
    ...(action === 'void'
      ? [
          statement(
            'UPDATE consol_items SET activeKey=NULL,removedAt=?,removeReason=? WHERE consolId=? AND activeKey IS NOT NULL AND EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)',
            stamp,
            reason,
            c.id,
            c.id,
            revision,
          ),
        ]
      : []),
    statement(
      'UPDATE orders SET lastMutation=?,updatedAt=? WHERE id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=?)',
      revision,
      stamp,
      JSON.stringify(rows.map((o) => o.id)),
      c.id,
      revision,
    ),
    audit(member, c.id, requestId, t.label, reason, payload, stamp, revision),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '콘솔·항편·입고·패킹 조건이 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: c.id };
}
