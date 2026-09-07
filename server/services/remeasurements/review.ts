import type { Member } from '@/domain/types';
import {financialAccess} from '@/domain/staff';
import type { Invoice } from '@/domain/billing';
import type {
  MeasurementRecord,
  MeasuredPrice,
} from '@/domain/remeasurements/types';
import { ensure, text, uuid } from '@/domain/validation';
import { database, first, id, now, statement } from '@/server/db';
import { measuredOrder, latestMeasurement } from './query';
export async function reviewMeasurement(
  member: Member,
  orderId: string,
  data: Record<string, unknown>,
) {
  ensure(financialAccess(member),'회계 담당자 또는 상급자만 차액을 승인할 수 있습니다.',403);
  const order = await measuredOrder(member, orderId),
    reviewId = uuid(data.reviewId);
  ensure(typeof data.approve === 'boolean', '승인 또는 반려를 선택하세요.');
  const approve = data.approve,
    reason = text(
      data.reason,
      member.role === 'admin' && approve ? '관리자 승인 근거' : '검토 사유',
      1000,
    );
  const review = await first<MeasurementRecord>(
    'SELECT * FROM measurement_reviews WHERE id=? AND orderId=?',
    reviewId,
    orderId,
  );
  ensure(review, '실측 요청을 찾을 수 없습니다.', 404);
  ensure(
    data.expectedDelta === review.delta,
    '차액을 확인한 뒤 처리하세요.',
    409,
  );
  if (review.status !== 'pending') {
    ensure(
      review.status === (approve ? 'approved' : 'rejected') &&
        review.reviewedBy === member.id &&
        review.reviewReason === reason,
      '이미 처리된 실측 요청입니다.',
      409,
    );
    return { id: reviewId };
  }
  ensure(
    !approve || ['arrived', 'received'].includes(order.status),
    '오더 상태를 확인한 뒤 승인하세요.',
    409,
  );
  const latest = await latestMeasurement(orderId);
  ensure(
    review.baseId === (latest?.id || ''),
    '이전 실측 기준이 변경되었습니다.',
    409,
  );
  const invoice = await first<Invoice>(
    "SELECT i.* FROM invoice_lines l JOIN invoices i ON i.id=l.invoiceId WHERE l.activeKey=? AND i.status='issued'",
    `${orderId}:receivable`,
  );
  const after: MeasuredPrice = JSON.parse(review.afterSnapshot);
  const stamp = now(),
    mutation = id(),
    period = new Date(Date.parse(stamp) + 9 * 3600000)
      .toISOString()
      .slice(0, 7);
  // Serialize with invoice creation/cancellation and warehouse/order mutations.
  const invoiceGuard = invoice
    ? "EXISTS(SELECT 1 FROM invoice_lines l JOIN invoices i ON i.id=l.invoiceId WHERE l.activeKey=? AND i.id=? AND i.lastMutation=? AND i.status='issued')"
    : 'NOT EXISTS(SELECT 1 FROM invoice_lines WHERE activeKey=?)';
  const commands = [
    statement(
      `UPDATE orders SET fee=?,updatedAt=?,lastMutation=? WHERE id=? AND lastMutation=? AND EXISTS(SELECT 1 FROM measurement_reviews WHERE id=? AND status='pending') AND ${invoiceGuard}`,
      approve ? after.charge.amount : order.fee,
      stamp,
      mutation,
      orderId,
      order.lastMutation,
      reviewId,
      `${orderId}:receivable`,
      ...(invoice ? [invoice.id, invoice.lastMutation] : []),
    ),
    statement(
      `UPDATE measurement_reviews SET status=?,pendingKey=NULL,reviewedBy=?,reviewedName=?,reviewedAt=?,reviewReason=? WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)`,
      approve ? 'approved' : 'rejected',
      member.id,
      member.name,
      stamp,
      reason,
      reviewId,
      orderId,
      mutation,
    ),
  ];
  if (approve && invoice && review.delta !== 0)
    commands.push(
      statement(
        `INSERT INTO weight_adjustments (id,orderId,merchantId,currency,invoiceId,reference,period,amount,settled,createdAt,lastMutation) SELECT ?,?,?,?,?,?,?,?,0,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)`,
        reviewId,
        orderId,
        order.merchantId,
        order.currency,
        invoice.id,
        order.reference,
        period,
        review.delta,
        stamp,
        mutation,
        orderId,
        mutation,
      ),
    );
  commands.push(
    statement(
      'INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)',
      id(),
      orderId,
      member.name,
      approve ? '창고 실측 승인' : '창고 실측 반려',
      `${after.weight}kg · ${reason}`,
      stamp,
      orderId,
      mutation,
    ),
  );
  const result = await database().batch(commands);
  ensure(
    result[0].meta.changes === 1,
    '오더·명세서 또는 승인 상태가 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: reviewId };
}
