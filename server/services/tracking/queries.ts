import type { Member, Order } from '@/domain/types';
import type {
  TrackingOrder,
  TrackingRow,
  TrackingDetail,
  FlightMaster,
  MasterEvent,
  TrackingItem,
} from '@/domain/tracking';
import { masterStages } from '@/domain/tracking';
import { ensure } from '@/domain/validation';
import { all, first } from '@/server/db';
import { trackingAccess, canDeliver } from './access';
import { externalTimeline, externalTimelineLabel } from '../integrations/query';
const fields = [
  'id',
  'reference',
  'merchantId',
  'merchantName',
  'customerName',
  'customerAddress',
  'customerPhone',
  'items',
  'boxes',
  'weight',
  'status',
  'pickedCount',
  'receivedCount',
  'createdAt',
  'hubId',
] as const;
function publicOrder(order: Order): TrackingOrder {
  return Object.fromEntries(
    fields.map((k) => [k, order[k]]),
  ) as unknown as TrackingOrder;
}
export async function trackingDetail(
  member: Member,
  orderId: string,
): Promise<TrackingDetail> {
  const { order, delivery } = await trackingAccess(member, orderId);
  const booking = await first<{ flightId: string }>(
    'SELECT flightId FROM shipment_flights WHERE orderId=?',
    orderId,
  );
  const [master, masterEvents, events, scans, alerts] = await Promise.all([
    booking
      ? first<FlightMaster>(
          'SELECT * FROM flight_masters WHERE flightId=?',
          booking.flightId,
        )
      : null,
    booking
      ? all<MasterEvent>(
          'SELECT * FROM master_events WHERE flightId=? ORDER BY occurredAt',
          booking.flightId,
        )
      : [],
    all<{ id: string; action: string; detail: string; createdAt: string }>(
      'SELECT id,action,detail,createdAt FROM events WHERE orderId=? ORDER BY createdAt',
      orderId,
    ),
    all<{ parcel: number; createdAt: string }>(
      'SELECT parcel,createdAt FROM delivery_scans WHERE orderId=? ORDER BY createdAt',
      orderId,
    ),
    booking
      ? all<{ id: string; title: string; body: string; severity: string }>(
          "SELECT id,title,body,severity FROM flight_alerts WHERE flightId=? AND status='active' ORDER BY createdAt DESC",
          booking.flightId,
        )
      : [],
  ]);
  const timeline: TrackingItem[] = events.map((e) => ({
    id: e.id,
    label: e.action,
    detail: e.detail,
    at: e.createdAt,
    source: 'order',
  }));
  timeline.push(
    ...masterEvents.map((e) => ({
      id: e.id,
      label: masterStages.find((s) => s.value === e.stage)?.label || e.stage,
      detail: `${e.masterNumber} · ${e.location}${e.note ? ' · ' + e.note : ''} · 관리자 입력`,
      at: e.occurredAt,
      source: 'master' as const,
    })),
  );
  if (order.receivedCount === order.boxes) {
    const last = await first<{ at: string }>(
      "SELECT MAX(createdAt) at FROM scans WHERE orderId=? AND stage='receive'",
      orderId,
    );
    if (last?.at)
      timeline.push({
        id: 'warehouse-closed',
        label: '입고 마감 완료',
        detail: `${order.boxes}박스 검수 완료`,
        at: last.at,
        source: 'scan',
      });
  }
  timeline.push(
    ...(await externalTimeline(orderId, booking?.flightId)).map((e) => ({
      id: e.id,
      label: externalTimelineLabel(e.stage),
      detail: `${e.providerName} · ${e.reference} · ${e.location} · ${e.note} · ${e.source === 'file' ? '파일 등록 자료' : '운영자 입력 자료'}`,
      at: e.occurredAt,
      source: 'external' as const,
    })),
  );
  timeline.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  return {
    order: publicOrder(order),
    viewerRole: member.role,
    master,
    delivery: delivery
      ? {
          orderId: delivery.orderId,
          driverId: delivery.driverId,
          driverName: delivery.driverName,
          status: delivery.status,
          scannedCount: delivery.scannedCount,
          recipientName: delivery.recipientName,
          signatureType: delivery.signatureType,
          deliveredAt: delivery.deliveredAt,
          revision: delivery.revision,
          createdAt: delivery.createdAt,
          updatedAt: delivery.updatedAt,
        }
      : null,
    timeline,
    scans,
    canDeliver: !!delivery && canDeliver(member, delivery),
    alerts,
  };
}
export async function listTracking(member: Member, params: URLSearchParams) {
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const where: string[] = [],
    values: unknown[] = [];
  if (member.role === 'merchant') {
    where.push('o.merchantId=?');
    values.push(member.partnerId);
  }
  if (member.role === 'driver') {
    where.push(
      params.get('delivery') === '1'
        ? 'd.driverId=?'
        : '(o.driverId=? OR d.driverId=?)',
    );
    values.push(member.partnerId);
    if (params.get('delivery') !== '1') values.push(member.partnerId);
  }
  if (member.role === 'admin' && params.get('merchantId')) {
    where.push('o.merchantId=?');
    values.push(params.get('merchantId'));
  }
  if (member.role === 'admin' && params.get('driverId')) {
    where.push('d.driverId=?');
    values.push(params.get('driverId'));
  }
  if (params.get('delivery') === '1') where.push('d.orderId IS NOT NULL');
  if (params.get('flightId')) {
    where.push('b.flightId=?');
    values.push(params.get('flightId'));
  }
  const status = params.get('status');
  if (status === 'delivered') where.push("d.status='delivered'");
  if (status === 'pending')
    where.push(
      "o.status<>'cancelled' AND (d.status IS NULL OR d.status<>'delivered')",
    );
  const q = (params.get('q') || '').trim();
  ensure(q.length <= 100, '검색어는 100자 이하로 입력하세요.');
  if (q) {
    where.push(
      '(o.reference LIKE ? OR o.customerName LIKE ? OR m.masterNumber LIKE ? OR f.code LIKE ?)',
    );
    values.push(...Array(4).fill(`%${q}%`));
  }
  const join =
    'FROM orders o LEFT JOIN shipment_flights b ON b.orderId=o.id LEFT JOIN flights f ON f.id=b.flightId LEFT JOIN flight_masters m ON m.flightId=f.id LEFT JOIN deliveries d ON d.orderId=o.id';
  const filter = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [orders, count] = await Promise.all([
    all<TrackingRow>(
      `SELECT ${fields.map((k) => 'o.' + k).join(',')},f.id flightId,COALESCE(f.code,'') flightCode,COALESCE(m.masterNumber,'') masterNumber,m.stage masterStage,d.status deliveryStatus,d.driverId deliveryDriverId,d.deliveredAt,COALESCE(d.scannedCount,0) scannedCount ${join} ${filter} ORDER BY o.createdAt DESC,o.id LIMIT 30 OFFSET ?`,
      ...values,
      page * 30,
    ),
    first<{ n: number }>(`SELECT COUNT(*) n ${join} ${filter}`, ...values),
  ]);
  return { orders, total: count?.n || 0, pageSize: 30 };
}
