import type { Flight } from '../flights';
export const consolStatuses = [
  { value: 'draft', label: '편성 중' },
  { value: 'sealed', label: '편성 확정' },
  { value: 'loaded', label: '탑재 확인' },
  { value: 'void', label: '취소' },
];
export interface Consol {
  id: string;
  number: string;
  flightId: string;
  provider: string;
  note: string;
  status: 'draft' | 'sealed' | 'loaded' | 'void';
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface ConsolOrder {
  id: string;
  reference: string;
  merchantId: string;
  merchantName: string;
  boxes: number;
  weight: number;
  status: string;
  lastMutation: string;
  pickupAt: string;
  deadline: string;
  receivedCount: number;
  flightId: string;
  consolId: string | null;
  consolNumber: string | null;
  consolStatus: string | null;
  packingRevision: string | null;
  deliveryId: string | null;
  pendingMeasurement: number;
}
export interface ConsolItem {
  id: string;
  orderId: string;
  reference: string;
  merchantName: string;
  boxes: number;
  weight: number;
  packingRevision: string;
  activeKey: string | null;
  createdAt: string;
  removedAt: string | null;
  removeReason: string;
  status: string;
  receivedCount: number;
}
export interface ConsolDetail {
  capacity:{limit:import('../capacity/types').CapacityLimit;summary:import('../capacity/types').CapacitySummary};
  consol: Consol;
  flight: Flight;
  items: ConsolItem[];
  events: {
    id: string;
    action: string;
    reason: string;
    actorName: string;
    createdAt: string;
  }[];
}
export interface MoveInput {
  sourceFlightId: string;
  targetFlightId: string;
  orderIds: string[];
  reason: string;
  offloadConfirmed: boolean;
}
export interface MovePreview {
  capacity: {limit:import('../capacity/types').CapacityLimit; current:import('../capacity/types').CapacityTotals; incoming:import('../capacity/types').CapacityTotals; projected:import('../capacity/types').CapacityTotals};
  token: string;
  source: Flight;
  target: Flight;
  orders: Pick<
    ConsolOrder,
    | 'id'
    | 'reference'
    | 'merchantName'
    | 'boxes'
    | 'weight'
    | 'status'
    | 'deadline'
    | 'consolNumber'
  >[];
  costs: { currency: string; amount: number; count: number }[];
  invoiceCount: number;
  sourceMaster: string;
  targetMaster: string;
  alertCount: number;
}
export interface RouteHistory {
  id: string;
  sourceCode: string;
  targetCode: string;
  reason: string;
  actorName: string;
  createdAt: string;
  oldDeadline: string;
  newDeadline: string;
}
