import type { Member } from '@/domain/types';
import type { Voucher } from '@/domain/ledger';
import type { Invoice } from '@/domain/billing';
import { billingDate, billingToday } from '@/domain/billing';
import { ensure, text, uuid } from '@/domain/validation';
import { toMinorUnits } from '@/domain/money';
import { database, first, statement, id, now } from '@/server/db';
import { ledgerAccess, voucherAccess } from './access';
export async function settleVoucher(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  ledgerAccess(m, true);
  const v = await voucherAccess(m, key),
    requestId = uuid(d.requestId),
    kind = text(d.kind, '결제 처리'),
    amount = toMinorUnits(d.amount, v.currency),
    businessDate = billingDate(d.businessDate),
    period = businessDate.slice(0, 7),
    reference = text(d.reference, '거래·상계 참조', 200),
    reason = text(d.reason, '처리 사유', 1000);
  ensure(
    ['cash', 'offset'].includes(kind),
    '입출금 기록 또는 상계를 선택하세요.',
  );
  ensure(
    amount > 0 && businessDate <= billingToday(),
    '금액과 실제 업무 날짜를 확인하세요.',
  );
  const targetType =
      kind === 'offset' ? text(d.targetType, '상계 대상 종류') : '',
    targetId = kind === 'offset' ? uuid(d.targetId) : '';
  ensure(
    kind !== 'offset' || ['invoice', 'voucher'].includes(targetType),
    '상계 대상을 확인하세요.',
  );
  ensure(targetId !== key, '같은 전표끼리 상계할 수 없습니다.');
  const payload = JSON.stringify({
      voucherId: key,
      kind,
      amount,
      businessDate,
      reference,
      reason,
      targetType,
      targetId,
    }),
    prior = await first<{ payload: string; actorId: string }>(
      'SELECT payload,actorId FROM ledger_settlements WHERE id=?',
      requestId,
    );
  if (prior) {
    ensure(
      prior.payload === payload && prior.actorId === m.id,
      '다른 결제 기록에 사용한 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  ensure(
    d.revision === v.revision && v.amount - v.settled >= amount,
    '전표 잔액이 변경되었습니다.',
    409,
  );
  const mutation = id(),
    commands = [];
  if (kind === 'offset') {
    const target =
      targetType === 'invoice'
        ? await first<Invoice>(
            "SELECT * FROM invoices WHERE id=? AND status='issued'",
            targetId,
          )
        : await first<Voucher>(
            'SELECT * FROM ledger_vouchers WHERE id=?',
            targetId,
          );
    ensure(
      target &&
        target.partnerId === v.partnerId &&
        target.currency === v.currency &&
        target.direction !== v.direction,
      '같은 거래처·통화의 반대 방향 미결 항목만 상계할 수 있습니다.',
    );
    const gate =
      'EXISTS(SELECT 1 FROM ledger_vouchers WHERE id=? AND revision=? AND amount-settled>=?)';
    commands.push(
      targetType === 'invoice'
        ? statement(
            `UPDATE invoices SET paid=paid+?,lastMutation=? WHERE id=? AND lastMutation=? AND status='issued' AND total-paid>=? AND ${gate}`,
            amount,
            mutation,
            targetId,
            (target as Invoice).lastMutation,
            amount,
            key,
            v.revision,
            amount,
          )
        : statement(
            `UPDATE ledger_vouchers SET settled=settled+?,revision=? WHERE id=? AND revision=? AND amount-settled>=? AND ${gate}`,
            amount,
            mutation,
            targetId,
            (target as Voucher).revision,
            amount,
            key,
            v.revision,
            amount,
          ),
    );
  }
  const targetGuard =
    kind === 'cash'
      ? '1=1'
      : targetType === 'invoice'
        ? 'EXISTS(SELECT 1 FROM invoices WHERE id=? AND lastMutation=?)'
        : 'EXISTS(SELECT 1 FROM ledger_vouchers WHERE id=? AND revision=?)';
  commands.push(
    statement(
      `UPDATE ledger_vouchers SET settled=settled+?,revision=? WHERE id=? AND revision=? AND amount-settled>=? AND ${targetGuard}`,
      amount,
      mutation,
      key,
      v.revision,
      amount,
      ...(kind === 'cash' ? [] : [targetId, mutation]),
    ),
  );
  commands.push(
    statement(
      'INSERT INTO ledger_settlements(id,voucherId,targetType,targetId,kind,amount,period,businessDate,reference,reason,payload,actorId,actorName,createdAt) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ledger_vouchers WHERE id=? AND revision=?)',
      requestId,
      key,
      targetType,
      targetId,
      kind,
      amount,
      period,
      businessDate,
      reference,
      reason,
      payload,
      m.id,
      m.name,
      now(),
      key,
      mutation,
    ),
  );
  const results = await database().batch(commands);
  ensure(
    results.at(-1)?.meta.changes === 1,
    '상계 대상 또는 전표 잔액이 변경되었습니다.',
    409,
  );
  return { id: requestId };
}
