import type { Currency } from '../money';
export const costCategories = [
  { value: 'air', label: '항공료' },
  { value: 'consol', label: '콘솔비' },
  { value: 'customs', label: '통관 수수료' },
  { value: 'delivery', label: '현지 배송비' },
  { value: 'storage', label: '창고·보관료' },
  { value: 'other', label: '기타 운송 원가' },
];
export const allocationMethods = [
  { value: 'weight', label: '승인 실중량 비례' },
  { value: 'boxes', label: '박스 수 비례' },
  { value: 'equal', label: '오더 건수 균등' },
  { value: 'direct', label: '오더 1건 직접' },
  { value: 'unallocated', label: '항편 공통 · 미배부' },
];
export type AllocationMethod =
  | 'weight'
  | 'boxes'
  | 'equal'
  | 'direct'
  | 'unallocated';
export interface AllocationInput {
  method: AllocationMethod;
  scope: 'flight' | 'selected';
  orderIds: string[];
}
export interface Supplier {
  id: string;
  name: string;
  kind: string;
  contact: string;
  note: string;
  active: number;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface CostInput extends AllocationInput {
  supplierId: string;
  flightId: string;
  category: string;
  currency: Currency;
  amount: number;
  documentNo: string;
  lineNumber: number;
  period: string;
  dueDate: string;
  note: string;
}
export interface CostEntry {
  id: string;
  supplierId: string;
  supplierName: string;
  flightId: string;
  flightCode: string;
  category: string;
  currency: Currency;
  amount: number;
  paid: number;
  documentNo: string;
  lineNumber: number;
  period: string;
  dueDate: string;
  note: string;
  status: 'posted' | 'void';
  allocationId: string;
  revision: string;
  createdBy: string;
  createdName: string;
  createdAt: string;
  requestPayload: string;
  activeKey: string | null;
}
export interface AllocationTarget {
  orderId: string;
  merchantId: string;
  merchantName: string;
  reference: string;
  weight: number;
  boxes: number;
  revision: string;
}
export interface CostAllocation {
  position: number;
  orderId: string | null;
  merchantId: string | null;
  merchantName: string;
  reference: string;
  basis: number;
  amount: number;
}
export interface CostPreview {
  token: string;
  input: CostInput;
  allocations: CostAllocation[];
  supplierName: string;
  flightCode: string;
  targetCount: number;
}
export interface CostRun {
  id: string;
  costId: string;
  method: AllocationMethod;
  scope: string;
  payload: string;
  reason: string;
  actorName: string;
  createdAt: string;
}
export interface CostDetail {
  cost: CostEntry;
  run: CostRun;
  allocations: CostAllocation[];
  runs: CostRun[];
  payments: {
    id: string;
    amount: number;
    reference: string;
    memo: string;
    actorName: string;
    createdAt: string;
  }[];
  events: {
    id: string;
    action: string;
    detail: string;
    actorName: string;
    createdAt: string;
  }[];
}
export interface ProfitRow {
  carriedCost?: number;
  flightId: string;
  flightCode: string;
  merchantId: string | null;
  merchantName: string;
  currency: Currency;
  revenue: number;
  unbilledRevenue: number;
  driverCost: number;
  unbilledDriverCost: number;
  supplierCost: number;
  orderCount: number;
  foreignCurrency: boolean;
  unallocated: boolean;
}
