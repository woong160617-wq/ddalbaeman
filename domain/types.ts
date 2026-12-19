import type { Currency } from './money';
export type Role = 'admin' | 'merchant' | 'driver';
export type Status =
  | 'pending'
  | 'assigned'
  | 'picked_up'
  | 'arrived'
  | 'received'
  | 'issue'
  | 'cancelled';
export interface Member {
  staffProfile?: import('./staff').StaffProfile;
  id: string;
  name: string;
  email: string;
  role: Role;
  partnerId: string | null;
  active: number;
}
export interface Partner {
  id: string;
  kind: 'merchant' | 'driver';
  name: string;
  phone: string;
  address: string;
  hubId: string | null;
  vehicle: string;
  capacity: number;
  dailyLimit?: number;
  mode?: string;
  area?: string;
  lat?: number | null;
  lon?: number | null;
  todayJobs?: number;
  available: number;
  active: number;
}
export interface Hub {
  sharing?: import('./sharing').SpaceInfo;
  kind?: 'warehouse' | 'space' | 'home';
  id: string;
  name: string;
  company: string;
  address: string;
  phone: string;
  cutoff: string;
  timezone: string;
  active: number;
  lat?: number | null;
  lon?: number | null;
}
export interface Customer {
  id: string;
  merchantId: string;
  name: string;
  phone: string;
  address: string;
  updatedAt: string;
}
export interface Order {
  flight?: import('./flights').OrderFlight;
  id: string;
  reference: string;
  merchantId: string;
  merchantName: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  pickupAddress: string;
  pickupPhone: string;
  hubId: string;
  driverId: string | null;
  status: Status;
  resumeStatus: Status | null;
  boxes: number;
  weight: number;
  items: string;
  notes: string;
  deadline: string;
  pickupAt: string;
  fee: number;
  currency: Currency;
  qrToken: string;
  createdAt: string;
  updatedAt: string;
  pickedCount: number;
  receivedCount: number;
  issue: string;
  lastMutation: string;
  pickupArea?: string;
  pickupLat?: number | null;
  pickupLon?: number | null;
}
export interface OrderEvent {
  id: string;
  orderId: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
}
export interface Attachment {
  id: string;
  orderId: string;
  name: string;
  size: number;
  contentType: string;
  createdAt: string;
}
export interface Workspace {
  member: Member;
  hubs: Hub[];
  partners: Partner[];
  customers: Customer[];
  orders: Order[];
  members: Member[];
  local: boolean;
}
export interface OrderDetail {
  order: Order;
  events: OrderEvent[];
  attachments: Attachment[];
  scans: import('./handover').Scan[];
  handover: import('./handover').Handover;
}
export interface CreateOrder {
  requestId: string;
  merchantId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  pickupAddress: string;
  pickupPhone: string;
  hubId: string;
  boxes: number;
  weight: number;
  items: string;
  notes: string;
  deadline: string;
  pickupAt: string;
  fee: number;
  currency: Currency;
  saveCustomer: boolean;
}
