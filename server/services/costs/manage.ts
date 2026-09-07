import type { Member } from '@/domain/types';
import type {
  CostEntry,
  CostInput,
  CostAllocation,
  CostRun,
} from '@/domain/costs/types';
import { costInput, allocationInput, costKey } from '@/domain/costs/validation';
import { admin } from '@/server/auth';
import { database, statement, first, id, now } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
import { prepareCost, allocationGuard } from './preview';
import { accessibleCost } from './query';
function allocationCommands(
  member: Member,
  costId: string,
  runId: string,
  input: CostInput,
  allocations: CostAllocation[],
  reason: string,
  stamp: string,
  mutation: string,
  payload: string,
) {
  return [
    statement(
      'INSERT INTO cost_runs (id,costId,method,scope,payload,reason,actorName,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cost_entries WHERE id=? AND revision=?)',
      runId,
      costId,
      input.method,
      input.scope,
      payload,
      reason,
      member.name,
      stamp,
      costId,
      mutation,
    ),
    statement(
      `INSERT INTO cost_allocations (runId,position,orderId,merchantId,merchantName,reference,basis,amount) SELECT ?,json_extract(value,'$.position'),json_extract(value,'$.orderId'),json_extract(value,'$.merchantId'),json_extract(value,'$.merchantName'),json_extract(value,'$.reference'),json_extract(value,'$.basis'),json_extract(value,'$.amount') FROM json_each(?) WHERE EXISTS(SELECT 1 FROM cost_entries WHERE id=? AND revision=?)`,
      runId,
      JSON.stringify(allocations),
      costId,
      mutation,
    ),
    costAudit(
      member,
      costId,
      '원가 배부',
      `${input.method} · ${allocations.length}개 배부 · ${reason}`,
      mutation,
      stamp,
    ),
  ];
}
export function costAudit(
  member: Member,
  costId: string,
  action: string,
  detail: string,
  revision: string,
  stamp = now(),
) {
  return statement(
    'INSERT INTO cost_events (id,costId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cost_entries WHERE id=? AND revision=?)',
    id(),
    costId,
    member.name,
    action,
    detail,
    stamp,
    costId,
    revision,
  );
}
export async function createCost(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const requestId = uuid(data.requestId),
    input = costInput(data),
    payload = JSON.stringify(input);
  const prior = await first<CostEntry>(
    'SELECT * FROM cost_entries WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.createdBy === member.id && prior.requestPayload === payload,
      '다른 원가 요청에 사용된 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  const p = await prepareCost(member, input);
  ensure(
    data.previewToken === p.token,
    '공급처·항편·실측 또는 오더가 변경되었습니다. 배부를 다시 확인하세요.',
    409,
  );
  const guard = allocationGuard(input.flightId, input, p.targets),
    mutation = id(),
    runId = id(),
    stamp = now();
  let result;
  try {
    result = await database().batch([
      statement(
        `INSERT INTO cost_entries (id,supplierId,supplierName,flightId,flightCode,category,currency,amount,paid,documentNo,lineNumber,period,dueDate,note,status,allocationId,revision,createdBy,createdName,createdAt,requestPayload,activeKey) SELECT ?,?,?,?,?,?,?,?,0,?,?,?,?,?,'posted',?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cost_suppliers WHERE id=? AND revision=? AND active=1) AND EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?) AND ${guard.sql}`,
        requestId,
        input.supplierId,
        p.supplier.name,
        input.flightId,
        p.flight.code,
        input.category,
        input.currency,
        input.amount,
        input.documentNo,
        input.lineNumber,
        input.period,
        input.dueDate,
        input.note,
        runId,
        mutation,
        member.id,
        member.name,
        stamp,
        payload,
        costKey(input),
        input.supplierId,
        p.supplier.revision,
        input.flightId,
        p.flight.revision,
        ...guard.values,
      ),
      ...allocationCommands(
        member,
        requestId,
        runId,
        input,
        p.allocations,
        '최초 등록',
        stamp,
        mutation,
        payload,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(
        false,
        '같은 공급처 청구서·항목이 이미 등록되었거나 처리 중입니다.',
        409,
      );
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '원가 배부 기준이 변경되었습니다. 미리보기를 다시 확인하세요.',
    409,
  );
  return { id: requestId };
}
export async function changeAllocation(
  member: Member,
  costId: string,
  data: Record<string, unknown>,
) {
  const cost = await accessibleCost(member, costId),
    selection = allocationInput(data),
    reason = text(data.reason, '배부 변경 사유', 1000),
    input: CostInput = { ...JSON.parse(cost.requestPayload), ...selection };
  const requestId = uuid(data.requestId),
    payload = JSON.stringify({ selection, reason, actorId: member.id });
  const prior = await first<CostRun>(
    'SELECT * FROM cost_runs WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.costId === costId && prior.payload === payload,
      '다른 배부 요청에 사용된 번호입니다.',
      409,
    );
    return { id: costId };
  }
  ensure(
    cost.status === 'posted' && data.revision === cost.revision,
    '원가가 변경되었거나 취소되었습니다.',
    409,
  );
  const p = await prepareCost(member, input, true);
  if (data.action === 'previewAllocation')
    return {
      input,
      token: p.token,
      allocations: p.allocations,
      supplierName: p.supplier.name,
      flightCode: p.flight.code,
      targetCount: p.targets.length,
    };
  ensure(
    data.previewToken === p.token,
    '배부 대상이 변경되었습니다. 다시 확인하세요.',
    409,
  );
  const count = await first<{ n: number }>(
    'SELECT count(*) n FROM cost_runs WHERE costId=?',
    costId,
  );
  ensure(
    (count?.n || 0) < 100,
    '한 원가의 배부 이력은 100회까지 가능합니다.',
    422,
  );
  const guard = allocationGuard(cost.flightId, input, p.targets),
    mutation = id(),
    stamp = now();
  const result = await database().batch([
    statement(
      `UPDATE cost_entries SET allocationId=?,revision=? WHERE id=? AND revision=? AND status='posted' AND EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?) AND ${guard.sql} AND (SELECT count(*) FROM cost_runs WHERE costId=?)<100`,
      requestId,
      mutation,
      costId,
      cost.revision,
      cost.flightId,
      p.flight.revision,
      ...guard.values,
      costId,
    ),
    ...allocationCommands(
      member,
      costId,
      requestId,
      input,
      p.allocations,
      reason,
      stamp,
      mutation,
      payload,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '원가 또는 배부 기준이 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: costId };
}
export async function voidCost(
  member: Member,
  costId: string,
  data: Record<string, unknown>,
) {
  const cost = await accessibleCost(member, costId),
    reason = text(data.reason, '취소 사유', 1000),
    mutation = id();
  const revision = text(data.revision, '원가 버전');
  const result = await database().batch([
    statement(
      "UPDATE cost_entries SET status='void',activeKey=NULL,revision=? WHERE id=? AND revision=? AND status='posted' AND paid=0",
      mutation,
      cost.id,
      revision,
    ),
    costAudit(member, cost.id, '원가 취소', reason, mutation),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '지급 기록이 있거나 원가가 변경되었습니다. 지급된 원가는 취소할 수 없습니다.',
    409,
  );
  return { id: cost.id };
}
