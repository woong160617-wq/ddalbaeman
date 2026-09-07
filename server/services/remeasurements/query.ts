import type { Member, Order } from '@/domain/types';
import {
  bookingCharge,
  type Charge,
  type FlightBooking,
} from '@/domain/flights';
import { ensure, uuid } from '@/domain/validation';
import { ownOrder } from '@/server/auth';
import { all, first } from '@/server/db';
import {
  reviewView,
  type MeasurementRecord,
  type MeasuredPrice,
  type WeightAdjustment,
  type MeasurementFile,
} from '@/domain/remeasurements/types';
export async function measuredOrder(member: Member, orderId: string) {
  ensure(
    member.role !== 'driver',
    '실측 운임은 해당 화주와 관리자만 확인할 수 있습니다.',
    403,
  );
  const order = await first<Order>(
    'SELECT * FROM orders WHERE id=?',
    uuid(orderId),
  );
  ensure(order, '오더를 찾을 수 없습니다.', 404);
  ownOrder(member, order);
  return order;
}
export async function latestMeasurement(orderId: string) {
  return first<MeasurementRecord>(
    "SELECT * FROM measurement_reviews WHERE orderId=? AND status='approved' ORDER BY reviewedAt DESC,rowid DESC LIMIT 1",
    orderId,
  );
}
export async function measurementContext(member: Member, orderId: string) {
  const order = await measuredOrder(member, orderId);
  const booking = await first<FlightBooking>(
    'SELECT * FROM order_flights WHERE orderId=?',
    orderId,
  );
  ensure(
    booking,
    '항편 단가로 접수한 오더에서 실측 운임을 산출할 수 있습니다.',
    422,
  );
  const latest = await latestMeasurement(orderId);
  const original: MeasuredPrice = {
    weight: order.weight,
    measurements: JSON.parse(booking.measurements || '[]'),
    charge: bookingCharge(booking, 'receivable'),
  };
  return {
    order,
    booking,
    latest,
    original,
    current: latest
      ? (JSON.parse(latest.afterSnapshot) as MeasuredPrice)
      : original,
  };
}
export async function currentCharges(
  ids: string[],
): Promise<Map<string, Charge>> {
  if (!ids.length) return new Map();
  const rows = await all<MeasurementRecord>(
    `SELECT m.* FROM measurement_reviews m WHERE m.orderId IN (SELECT value FROM json_each(?)) AND m.status='approved' AND m.rowid=(SELECT x.rowid FROM measurement_reviews x WHERE x.orderId=m.orderId AND x.status='approved' ORDER BY x.reviewedAt DESC,x.rowid DESC LIMIT 1)`,
    JSON.stringify(ids),
  );
  return new Map(
    rows.map((r) => {
      const after: MeasuredPrice = JSON.parse(r.afterSnapshot);
      return [
        r.orderId,
        {
          ...after.charge,
          remeasurement: {
            id: r.id,
            originalKg: JSON.parse(r.beforeSnapshot).weight,
            measuredKg: after.weight,
            approvedAt: r.reviewedAt!,
            approvedBy: r.reviewedName!,
            reason: r.reason,
          },
        },
      ];
    }),
  );
}
export async function measurementDetail(member: Member, orderId: string) {
  const { order, original, current, latest } = await measurementContext(
    member,
    orderId,
  );
  const [records, evidence, adjustments, payments] = await Promise.all([
    all<MeasurementRecord>(
      'SELECT * FROM measurement_reviews WHERE orderId=? ORDER BY createdAt DESC,rowid DESC LIMIT 101',
      orderId,
    ),
    all<MeasurementFile>(
      'SELECT id,orderId,name,size,contentType,createdAt FROM measurement_files WHERE orderId=? ORDER BY createdAt DESC',
      orderId,
    ),
    all<WeightAdjustment>(
      'SELECT * FROM weight_adjustments WHERE orderId=? ORDER BY createdAt DESC,rowid DESC',
      orderId,
    ),
    all(
      'SELECT p.* FROM adjustment_payments p JOIN weight_adjustments a ON a.id=p.adjustmentId WHERE a.orderId=? ORDER BY p.createdAt DESC,p.rowid DESC',
      orderId,
    ),
  ]);
  return {
    order: {
      id: order.id,
      reference: order.reference,
      boxes: order.boxes,
      currency: order.currency,
      status: order.status,
      lastMutation: order.lastMutation,
    },
    original,
    current,
    baseId: latest?.id || '',
    reviews: records.slice(0, 100).map(reviewView),
    hasMore: records.length > 100,
    evidence,
    adjustments,
    payments,
  };
}
export async function measurementQueue(
  member: Member,
  params: URLSearchParams,
) {
  ensure(member.role !== 'driver', '화주 또는 관리자 메뉴입니다.', 403);
  const status = params.get('status') || 'pending';
  ensure(
    ['pending', 'approved', 'rejected', 'all'].includes(status),
    '상태를 확인하세요.',
  );
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const where = ['1=1'],
    values: unknown[] = [];
  if (member.role === 'merchant') {
    where.push('m.merchantId=?');
    values.push(member.partnerId);
  } else if (params.get('merchantId')) {
    where.push('m.merchantId=?');
    values.push(params.get('merchantId'));
  }
  if (status !== 'all') {
    where.push('m.status=?');
    values.push(status);
  }
  if (params.get('q')) {
    where.push('instr(o.reference,?)>0');
    values.push(params.get('q')!.trim().slice(0, 100));
  }
  const clause = where.join(' AND ');
  const [rows, count] = await Promise.all([
    all(
      `SELECT m.id,m.orderId,m.currency,m.delta,m.status,m.createdAt,m.reason,o.reference,o.merchantName,a.amount adjustmentAmount,a.settled FROM measurement_reviews m JOIN orders o ON o.id=m.orderId LEFT JOIN weight_adjustments a ON a.id=m.id WHERE ${clause} ORDER BY m.createdAt DESC,m.rowid DESC LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM measurement_reviews m JOIN orders o ON o.id=m.orderId WHERE ${clause}`,
      ...values,
    ),
  ]);
  return { rows, total: count?.n || 0, page };
}
