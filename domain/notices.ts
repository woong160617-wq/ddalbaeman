export const alertTypes = [
  { value: 'delay', label: '운항 지연' },
  { value: 'cancelled', label: '운항 취소' },
  { value: 'customs', label: '통관 특이사항' },
  { value: 'cargo', label: '화물 이상' },
  { value: 'other', label: '기타' },
];
export interface FlightAlert {
  id: string;
  flightId: string;
  type: string;
  severity: 'warning' | 'critical';
  title: string;
  body: string;
  status: 'active' | 'resolved';
  resolution: string;
  revision: string;
  createdBy: string;
  createdAt: string;
  resolvedAt: string | null;
  flightCode?: string;
  notices?: number;
  unread?: number;
}
export interface CompanyNotice {
  id: string;
  number: string;
  alertId: string;
  merchantId: string;
  merchantName: string;
  kind: 'issued' | 'resolved';
  title: string;
  body: string;
  flightCode: string;
  masterNumber: string;
  origin: string;
  destination: string;
  departureAt: string;
  timezone: string;
  createdAt: string;
  readAt: string | null;
  readBy: string | null;
}
export interface NoticeDetail {
  notice: CompanyNotice;
  orders: { orderId: string; reference: string; boxes: number }[];
  viewerRole: 'admin' | 'merchant' | 'driver';
}
