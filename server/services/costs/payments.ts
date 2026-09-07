import type { Member } from '@/domain/types';
import { toMinorUnits } from '@/domain/money';
import { ensure, text, uuid } from '@/domain/validation';
import { database, first, id, now, statement } from '@/server/db';
import { accessibleCost } from './query';
import { costAudit } from './manage';
export async function payCost(
  member: Member,
  costId: string,
  data: Record<string, unknown>,
) {
  const cost = await accessibleCost(member, costId),
    requestId = uuid(data.requestId),
    amount = toMinorUnits(data.amount, cost.currency),
    reference = text(data.reference, '지급 거래번호', 180),
    memo = text(data.memo, '지급 확인 메모', 500);
  ensure(amount > 0, '지급 확인 금액을 입력하세요.');
  const prior = await first<{
    costId: string;
    amount: number;
    reference: string;
    memo: string;
    actorId: string;
  }>('SELECT * FROM cost_payments WHERE id=?', requestId);
  if (prior) {
    ensure(
      prior.costId === costId &&
        prior.amount === amount &&
        prior.reference === reference &&
        prior.memo === memo &&
        prior.actorId === member.id,
      '다른 지급 기록에 사용된 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  ensure(
    data.revision === cost.revision,
    '지급 잔액이 변경되었습니다. 새로고침하세요.',
    409,
  );
  const mutation = id(),
    stamp = now();
  let result;
  try {
    result = await database().batch([
      statement(
        "UPDATE cost_entries SET paid=paid+?,revision=? WHERE id=? AND revision=? AND status='posted' AND paid+?<=amount",
        amount,
        mutation,
        costId,
        cost.revision,
        amount,
      ),
      statement(
        'INSERT INTO cost_payments (id,costId,amount,reference,memo,actorId,actorName,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cost_entries WHERE id=? AND revision=?)',
        requestId,
        costId,
        amount,
        reference,
        memo,
        member.id,
        member.name,
        stamp,
        costId,
        mutation,
      ),
      costAudit(
        member,
        costId,
        '공급처 지급 확인',
        `${reference} · ${memo}`,
        mutation,
        stamp,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '이미 처리 중인 지급입니다. 새로고침하세요.', 409);
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '잔액을 초과하거나 다른 요청에서 처리되었습니다.',
    409,
  );
  return { id: requestId };
}
