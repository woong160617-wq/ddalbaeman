import type { Order, Member } from './types';
export type MasterStage =
  | 'registered'
  | 'departed'
  | 'arrived'
  | 'customs_released';
export const masterStages = [
  { value: 'registered', label: '마스터 등록' },
  { value: 'departed', label: '항편 출발' },
  { value: 'arrived', label: '도착 공항 도착' },
  { value: 'customs_released', label: '통관 완료' },
];
export interface FlightMaster {
  flightId: string;
  masterNumber: string;
  trackingUrl: string;
  stage: MasterStage;
  occurredAt: string;
  location: string;
  note: string;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface MasterEvent {
  id: string;
  flightId: string;
  masterNumber: string;
  stage: MasterStage;
  occurredAt: string;
  location: string;
  note: string;
  actorName: string;
  createdAt: string;
}
export interface Delivery {
  orderId: string;
  driverId: string;
  driverName: string;
  status: 'assigned' | 'in_transit' | 'delivered';
  scannedCount: number;
  recipientName: string;
  signatureType: string;
  deliveredAt: string | null;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface TrackingItem {
  id: string;
  label: string;
  detail: string;
  at: string;
  source: 'order' | 'scan' | 'master' | 'delivery' | 'external';
}
export type TrackingOrder = Pick<
  Order,
  | 'id'
  | 'reference'
  | 'merchantId'
  | 'merchantName'
  | 'customerName'
  | 'customerAddress'
  | 'customerPhone'
  | 'items'
  | 'boxes'
  | 'weight'
  | 'status'
  | 'pickedCount'
  | 'receivedCount'
  | 'createdAt'
  | 'hubId'
>;
export interface TrackingDetail {
  order: TrackingOrder;
  viewerRole: Member['role'];
  master: FlightMaster | null;
  delivery: Delivery | null;
  timeline: TrackingItem[];
  scans: { parcel: number; createdAt: string }[];
  canDeliver: boolean;
  alerts: { id: string; title: string; body: string; severity: string }[];
}
export interface TrackingRow extends TrackingOrder {
  flightId: string | null;
  flightCode: string;
  masterNumber: string;
  masterStage: MasterStage | null;
  deliveryStatus: Delivery['status'] | null;
  deliveryDriverId: string | null;
  deliveredAt: string | null;
  scannedCount: number;
}
export function trackingLabel(row: TrackingRow) {
  if (row.status === 'cancelled') return '오더 취소';
  if (row.deliveryStatus === 'delivered') return '배송 완료';
  if (row.deliveryStatus === 'in_transit') return '배송지 스캔 중';
  if (row.deliveryStatus === 'assigned') return '최종 배송 중';
  if (row.status === 'received')
    return (
      masterStages.find(
        (s) => s.value === row.masterStage && s.value !== 'registered',
      )?.label || '입고 마감'
    );
  if (row.status === 'issue') return '확인 필요';
  if (row.status === 'picked_up' || row.status === 'arrived')
    return '픽업 완료';
  if (row.pickedCount > 0) return '픽업 스캔 중';
  return '픽업 대기';
}
