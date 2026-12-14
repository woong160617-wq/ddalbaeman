import type { Member, Order } from '@/domain/types';
import { all, first, now } from '@/server/db';
import { ensure, number } from '@/domain/validation';
import { attachFlights } from '../flights/bookings';

function scope(member: Member, p: URLSearchParams) {
  const role =
    member.role === 'admin' &&
    ['merchant', 'driver'].includes(p.get('viewRole') || '')
      ? p.get('viewRole')!
      : member.role;
  const partnerId =
    member.role === 'admin' ? p.get('partnerId') : member.partnerId;
  const values: unknown[] = [];
  const filters: string[] = [];
  if (role === 'merchant') {
    filters.push('o.merchantId=?');
    values.push(partnerId || '');
  }
  if (role === 'driver') {
    filters.push(
      "(o.driverId=? OR (o.status='pending' AND o.hubId=(SELECT hubId FROM partners WHERE id=? AND active=1)))",
    );
    values.push(partnerId || '', partnerId || '');
  }
  return { filters, values, viewer: { ...member, role, partnerId } as Member };
}
export function presentOrders(member: Member, rows: Order[]) {
  return rows.map((o) =>
    member.role === 'driver' &&
    (!member.partnerId || o.driverId !== member.partnerId)
      ? {
          ...o,
          customerName: '배차 후 확인',
          customerPhone: '',
          customerAddress: '',
          pickupPhone: '',
          qrToken: '',
          notes: '',
          issue: '',
          pickupAddress: '',
        }
      : o,
  );
}
export async function listOrders(member: Member, p: URLSearchParams) {
  const page = number(Number(p.get('page') || 0), '페이지', 0, 100000, true);
  const { filters, values, viewer } = scope(member, p);
  const q = (p.get('q') || '').trim();
  ensure(q.length <= 100, '검색어는 100자 이하로 입력하세요.');
  if (q) {
    // Unclaimed driver offers may be searched only by the fields shown to drivers.
    filters.push(
      viewer.role === 'driver'
        ? '(o.reference LIKE ? OR o.merchantName LIKE ? OR o.items LIKE ?)'
        : '(o.reference LIKE ? OR o.merchantName LIKE ? OR o.items LIKE ? OR o.customerName LIKE ?)',
    );
    values.push(...Array(viewer.role === 'driver' ? 3 : 4).fill('%' + q + '%'));
  }
  const status = p.get('status') || 'all';
  ensure(
    [
      'all',
      'attention',
      'pending',
      'assigned',
      'picked_up',
      'arrived',
      'received',
      'issue',
      'cancelled',
    ].includes(status),
    '상태를 확인하세요.',
  );
  if (status === 'attention') {
    filters.push(
      "(o.status='issue' OR (o.status NOT IN ('received','cancelled') AND o.deadline<?))",
    );
    values.push(now());
  } else if (status !== 'all') {
    filters.push('o.status=?');
    values.push(status);
  }
  if (p.get('hubId') && p.get('hubId') !== 'all') {
    filters.push('o.hubId=?');
    values.push(p.get('hubId'));
  }
  if (p.get('flightId')) {
    filters.push(
      'EXISTS(SELECT 1 FROM shipment_flights s WHERE s.orderId=o.id AND s.flightId=?)',
    );
    values.push(p.get('flightId'));
  }
  const where = filters.length ? filters.join(' AND ') : '1=1';
  const [rows, total] = await Promise.all([
    all<Order>(
      `SELECT o.* FROM orders o WHERE ${where} ORDER BY o.createdAt DESC,o.id DESC LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM orders o WHERE ${where}`,
      ...values,
    ),
  ]);
  return {
    rows: await attachFlights(viewer, presentOrders(viewer, rows)),
    total: total?.n || 0,
    page,
    pageSize: 50,
  };
}
export async function orderSummary(member: Member, p: URLSearchParams) {
  const { filters, values } = scope(member, p),
    where = filters.length ? filters.join(' AND ') : '1=1';
  return first(
    `SELECT count(*) total,coalesce(sum(status='issue' OR (status NOT IN ('received','cancelled') AND deadline<?)),0) attention,coalesce(sum(CASE WHEN status<>'cancelled' THEN boxes ELSE 0 END),0) boxes,
    coalesce(sum(status='pending'),0) pending,coalesce(sum(status IN ('picked_up','arrived')),0) transit,coalesce(sum(status='received'),0) received
    FROM orders o WHERE ${where}`,
    now(),
    ...values,
  );
}
