import type { Member } from '@/domain/types';
import {financialAccess} from '@/domain/staff';
import type { WeightAdjustment } from '@/domain/remeasurements/types';
import { toMinorUnits } from '@/domain/money';
import { ensure, text, uuid } from '@/domain/validation';
import { admin } from '@/server/auth';
import { database, first, id, now, statement } from '@/server/db';
import { measuredOrder } from './query';
export async function recordAdjustmentPayment(
  member: Member,
  orderId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  ensure(financialAccess(member),'회계 담당자 또는 상급자만 결제 내역을 처리할 수 있습니다.',403);
  await measuredOrder(member, orderId);
  const adjustmentId = uuid(data.adjustmentId),
    requestId = uuid(data.requestId);
  const adjustment = await first<WeightAdjustment>(
    'SELECT * FROM weight_adjustments WHERE id=? AND orderId=?',
    adjustmentId,
    orderId,
  );
  ensure(adjustment, '차액 전표를 찾을 수 없습니다.', 404);
  const amount = toMinorUnits(data.amount, adjustment.currency),
    reference = text(data.reference, '입금·환급 거래번호', 180),
    memo = text(data.memo, '확인 메모', 500);
  ensure(amount > 0, '실제 확인한 금액을 입력하세요.');
  const existing = await first<{
    adjustmentId: string;
    amount: number;
    reference: string;
    memo: string;
    createdBy: string;
  }>('SELECT * FROM adjustment_payments WHERE id=?', requestId);
  if (existing) {
    ensure(
      existing.adjustmentId === adjustmentId &&
        existing.amount === amount &&
        existing.reference === reference &&
        existing.memo === memo &&
        existing.createdBy === member.id,
      '다른 결제 기록에 사용된 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  ensure(
    data.revision === adjustment.lastMutation,
    '차액 잔액이 변경되었습니다. 새로고침하세요.',
    409,
  );
  const mutation = id(),
    stamp = now();
  let result;
  try {
    result = await database().batch([
      statement(
        'UPDATE weight_adjustments SET settled=settled+?,lastMutation=? WHERE id=? AND lastMutation=? AND settled+?<=abs(amount)',
        amount,
        mutation,
        adjustmentId,
        adjustment.lastMutation,
        amount,
      ),
      statement(
        'INSERT INTO adjustment_payments (id,adjustmentId,amount,reference,memo,createdBy,createdName,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weight_adjustments WHERE id=? AND lastMutation=?)',
        requestId,
        adjustmentId,
        amount,
        reference,
        memo,
        member.id,
        member.name,
        stamp,
        adjustmentId,
        mutation,
      ),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '이미 처리 중인 결제 기록입니다. 새로고침하세요.', 409);
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '잔액을 초과하거나 이미 처리되었습니다. 새로고침하세요.',
    409,
  );
  return { id: requestId };
}
