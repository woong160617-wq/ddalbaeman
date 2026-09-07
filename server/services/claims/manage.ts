import {approvedBatch} from '@/server/services/staff/approval-batch';
import type { Member } from '@/domain/types';
import { admin } from '@/server/auth';
import { database, first, now, statement } from '@/server/db';
import { ensure, text, date, uuid } from '@/domain/validation';
import { parcelSelection } from '@/domain/parcels';
import { toMinorUnits } from '@/domain/money';
import { claimKinds, claimResolutions } from '@/domain/claims';
import { trackingAccess } from '../tracking/access';
import { claimAccess } from './access';
async function replay(
  m: Member,
  requestId: string,
  claimId: string,
  payload: string,
) {
  const r = await first<{ claimId: string; actorId: string; payload: string }>(
    'SELECT claimId,actorId,payload FROM claim_events WHERE id=?',
    requestId,
  );
  if (!r) return false;
  ensure(
    r.claimId === claimId && r.actorId === m.id && r.payload === payload,
    '다른 내용으로 처리한 요청입니다.',
    409,
  );
  return true;
}
export async function createClaim(m: Member, d: Record<string, unknown>) {
  const { order } = await trackingAccess(m, uuid(d.orderId)),
    key = uuid(d.requestId),
    kind = text(d.kind, '유형'),
    parcels = parcelSelection(d.parcels, order.boxes),
    description = text(d.description, '상세 내용', 2000);
  ensure(
    claimKinds.some((k) => k.value === kind),
    '클레임 유형을 확인하세요.',
  );
  const payload = JSON.stringify({
    orderId: order.id,
    kind,
    parcels,
    description,
  });
  if (await replay(m, key, key, payload)) return { id: key };
  const stamp = now(),
    due = new Date(Date.now() + 72 * 3600000).toISOString();
  try {
    await database().batch([
      statement(
        "INSERT INTO shipment_claims(id,orderId,merchantId,reference,kind,parcels,description,status,activeKey,dueAt,currency,createdBy,revision,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,'open',?,?,?,?,?,?,?)",
        key,
        order.id,
        order.merchantId,
        order.reference,
        kind,
        JSON.stringify(parcels),
        description,
        order.id + ':' + kind,
        due,
        order.currency,
        m.id,
        key,
        stamp,
        stamp,
      ),
      statement(
        "INSERT INTO claim_events(id,claimId,action,note,actorId,actorName,payload,createdAt) VALUES(?,?,'클레임 접수',?,?,?,?,?)",
        key,
        key,
        description,
        m.id,
        m.name,
        payload,
        stamp,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '같은 오더·유형의 진행 중인 클레임이 있습니다.', 409);
    throw e;
  }
  return { id: key };
}
export async function updateClaim(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  const c = await claimAccess(m, key),
    requestId = uuid(d.requestId),
    action = text(d.action, '작업'),
    note = text(d.note, '처리 내용', 2000);
  ensure(
    ['note', 'assign', 'resolve', 'reject', 'reopen'].includes(action),
    '지원하지 않는 작업입니다.',
  );
  if (action !== 'note') admin(m);
  const payload = JSON.stringify({
    action,
    note,
    assignedTo: d.assignedTo ?? null,
    dueAt: d.dueAt ?? null,
    resolution: d.resolution ?? null,
    amount: d.amount ?? null,
    replacementOrderId: d.replacementOrderId ?? null,
    transactionRef: d.transactionRef ?? null,
  });
  if (await replay(m, requestId, key, payload)) return { id: key };
  let status = c.status,
    assigned = c.assignedTo,
    due = c.dueAt,
    resolution = c.resolution,
    amount = c.amount,
    replacement = c.replacementOrderId,
    transaction = c.transactionRef;
  if (action === 'assign') {
    ensure(
      ['open', 'investigating'].includes(c.status),
      '진행 중인 클레임에서 담당자를 지정하세요.',
      409,
    );
    assigned = text(d.assignedTo, '담당자');
    ensure(
      await first(
        "SELECT id FROM members WHERE id=? AND role='admin' AND active=1",
        assigned,
      ),
      '활성 관리자를 선택하세요.',
    );
    due = date(d.dueAt, '처리 기한');
    ensure(due > now(), '기한은 현재 이후로 지정하세요.');
    status = 'investigating';
  }
  if (action === 'resolve') {
    ensure(
      ['open', 'investigating'].includes(c.status),
      '진행 중인 클레임만 완료할 수 있습니다.',
      409,
    );
    resolution = text(d.resolution, '처리 결과');
    ensure(
      claimResolutions.some((r) => r.value === resolution),
      '처리 결과를 확인하세요.',
    );
    amount =
      resolution === 'compensation' ? toMinorUnits(d.amount, c.currency) : 0;
    transaction = text(
      d.transactionRef || '',
      '보상/반송 확인번호',
      200,
      false,
    );
    replacement =
      resolution === 'replacement' ? uuid(d.replacementOrderId) : '';
    if (resolution === 'compensation')
      ensure(
        amount > 0 && transaction,
        '보상 금액과 실제 지급 확인번호를 입력하세요.',
      );
    if (resolution === 'returned')
      ensure(transaction, '반송 확인번호를 입력하세요.');
    if (replacement)
      ensure(
        replacement !== c.orderId &&
          (await first(
            "SELECT id FROM orders WHERE id=? AND merchantId=? AND status<>'cancelled'",
            replacement,
            c.merchantId,
          )),
        '같은 화주의 별도 재배송 오더를 선택하세요.',
      );
    status = 'resolved';
  }
  if (action === 'reject') {
    ensure(
      ['open', 'investigating'].includes(c.status),
      '진행 중인 클레임만 반려할 수 있습니다.',
      409,
    );
    status = 'rejected';
  }
  if (action === 'reopen') {
    ensure(
      ['resolved', 'rejected'].includes(c.status),
      '완료·반려 건만 재개할 수 있습니다.',
      409,
    );
    status = 'open';
    due = new Date(Date.now() + 72 * 3600000).toISOString();
    resolution = '';
    amount = 0;
    replacement = '';
    transaction = '';
  }
  ensure(
    d.revision === c.revision,
    '클레임이 변경되었습니다. 새로고침하세요.',
    409,
  );
  const stamp = now();
  let r;
  try {
    const batch = [
      statement(
        'UPDATE shipment_claims SET status=?,assignedTo=?,dueAt=?,resolution=?,amount=?,replacementOrderId=?,transactionRef=?,activeKey=?,revision=?,updatedAt=? WHERE id=? AND revision=?',
        status,
        assigned,
        due,
        resolution,
        amount,
        replacement,
        transaction,
        ['resolved', 'rejected'].includes(status)
          ? null
          : c.orderId + ':' + c.kind,
        requestId,
        stamp,
        key,
        c.revision,
      ),
      statement(
        'INSERT INTO claim_events(id,claimId,action,note,actorId,actorName,payload,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM shipment_claims WHERE id=? AND revision=?)',
        requestId,
        key,
        action,
        note,
        m.id,
        m.name,
        payload,
        stamp,
        key,
        requestId,
      ),
    ];
    r = action==='resolve' && resolution==='compensation'
      ? await approvedBatch(m,'compensation',key,d,`${c.reference} · 보상 ${amount} ${c.currency} (최소 화폐단위) · ${transaction} · ${note}`,batch)
      : await database().batch(batch);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '같은 유형의 다른 클레임이 진행 중입니다.', 409);
    throw e;
  }
  ensure(r[0].meta.changes === 1, '클레임이 변경되었습니다.', 409);
  return { id: key };
}
