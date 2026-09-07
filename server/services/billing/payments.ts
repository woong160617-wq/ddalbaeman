import type { Member } from '@/domain/types';
import type { Payment } from '@/domain/billing';
import { toMinorUnits, formatMoney } from '@/domain/money';
import { ensure, text, uuid } from '@/domain/validation';
import { database, first, id, now, statement } from '@/server/db';
import { admin } from '@/server/auth';
import { accessibleInvoice, audit } from './access';

export async function recordPayment(
  member: Member,
  invoiceId: string,
  data: Record<string, unknown>,
) {
  const invoice = await accessibleInvoice(member, invoiceId);
  ensure(
    member.role !== 'driver',
    '기사 지급 내역은 관리자가 등록합니다.',
    403,
  );
  const requestId = uuid(data.requestId),
    amount = toMinorUnits(data.amount, invoice.currency);
  ensure(amount > 0, '결제 금액은 0보다 커야 합니다.');
  const reference = text(data.reference, '입금자·이체 참조', 200),
    memo = text(data.memo ?? '', '메모', 500, false);
  const method = text(data.method, '결제 수단');
  ensure(['bank', 'cash', 'other'].includes(method), '결제 수단을 확인하세요.');
  const existing = await first<Payment>(
    'SELECT * FROM payments WHERE id=?',
    requestId,
  );
  if (existing) {
    ensure(
      existing.invoiceId === invoiceId &&
        existing.amount === amount &&
        existing.reference === reference &&
        existing.method === method,
      '다른 결제에 사용된 요청 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  ensure(
    invoice.status === 'issued' && invoice.total - invoice.paid >= amount,
    '미결제 잔액을 초과하거나 취소된 명세서입니다.',
    409,
  );
  const mutation = id(),
    stamp = now(),
    confirmed = member.role === 'admin';
  const result = await database().batch([
    statement(
      `UPDATE invoices SET paid=paid+?,lastMutation=? WHERE id=? AND status='issued' AND total-paid>=? AND NOT EXISTS(SELECT 1 FROM payments WHERE id=?)`,
      confirmed ? amount : 0,
      mutation,
      invoiceId,
      amount,
      requestId,
    ),
    statement(
      'INSERT INTO payments (id,invoiceId,amount,method,reference,memo,status,createdBy,createdAt,confirmedBy,confirmedAt) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM invoices WHERE id=? AND lastMutation=?)',
      requestId,
      invoiceId,
      amount,
      method,
      reference,
      memo,
      confirmed ? 'confirmed' : 'pending',
      member.id,
      stamp,
      confirmed ? member.id : null,
      confirmed ? stamp : null,
      invoiceId,
      mutation,
    ),
    audit(
      member,
      invoiceId,
      confirmed
        ? invoice.direction === 'receivable'
          ? '입금 확인'
          : '지급 기록'
        : '입금 확인 요청',
      `${formatMoney(amount, invoice.currency)} · ${reference}`,
      mutation,
    ),
  ]);
  if (!result[0].meta.changes) {
    const duplicate = await first<Payment>(
      'SELECT * FROM payments WHERE id=?',
      requestId,
    );
    ensure(
      duplicate?.invoiceId === invoiceId &&
        duplicate.amount === amount &&
        duplicate.reference === reference &&
        duplicate.method === method,
      '잔액이나 결제 상태가 변경되었습니다. 새로고침하세요.',
      409,
    );
  }
  return { id: requestId };
}
export async function reviewPayment(
  member: Member,
  invoiceId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const invoice = await accessibleInvoice(member, invoiceId);
  const paymentId = uuid(data.paymentId),
    approve = data.approve;
  ensure(typeof approve === 'boolean', '확인 또는 반려를 선택하세요.');
  const payment = await first<Payment>(
    'SELECT * FROM payments WHERE id=? AND invoiceId=?',
    paymentId,
    invoiceId,
  );
  ensure(
    payment?.status === 'pending',
    '이미 처리되었거나 확인 대기 중인 입금이 아닙니다.',
    409,
  );
  const reason = text(data.reason ?? '', '처리 사유', 500, !approve),
    mutation = id(),
    stamp = now();
  const result = await database().batch([
    statement(
      "UPDATE invoices SET paid=paid+?,lastMutation=? WHERE id=? AND status='issued' AND total-paid>=? AND EXISTS(SELECT 1 FROM payments WHERE id=? AND invoiceId=? AND status='pending')",
      approve ? payment.amount : 0,
      mutation,
      invoiceId,
      approve ? payment.amount : 0,
      paymentId,
      invoiceId,
    ),
    statement(
      "UPDATE payments SET status=?,confirmedBy=?,confirmedAt=? WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM invoices WHERE id=? AND lastMutation=?)",
      approve ? 'confirmed' : 'rejected',
      member.id,
      approve ? stamp : null,
      paymentId,
      invoiceId,
      mutation,
    ),
    audit(
      member,
      invoiceId,
      approve ? '입금 확인' : '입금 요청 반려',
      `${formatMoney(payment.amount, invoice.currency)} · ${payment.reference}${reason ? ' · ' + reason : ''}`,
      mutation,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '잔액이 부족하거나 다른 관리자가 처리했습니다. 새로고침하세요.',
    409,
  );
  return { ok: true };
}
