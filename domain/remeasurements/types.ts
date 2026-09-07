import type { Charge } from '../flights';
import type { BoxMeasurement } from '../weights/types';
import type { Currency } from '../money';
export interface MeasuredPrice {
  weight: number;
  measurements: BoxMeasurement[];
  charge: Charge;
}
export interface MeasurementRecord {
  id: string;
  orderId: string;
  merchantId: string;
  currency: Currency;
  beforeSnapshot: string;
  afterSnapshot: string;
  evidenceIds: string;
  reason: string;
  delta: number;
  status: 'pending' | 'approved' | 'rejected';
  pendingKey: string | null;
  createdBy: string;
  createdName: string;
  createdAt: string;
  reviewedBy: string | null;
  reviewedName: string | null;
  reviewedAt: string | null;
  reviewReason: string;
  baseId: string;
}
export interface MeasurementReview extends Omit<
  MeasurementRecord,
  'beforeSnapshot' | 'afterSnapshot' | 'evidenceIds' | 'pendingKey'
> {
  before: MeasuredPrice;
  after: MeasuredPrice;
  evidenceIds: string[];
}
export interface MeasurementBasis {
  id: string;
  originalKg: number;
  measuredKg: number;
  approvedAt: string;
  approvedBy: string;
  reason: string;
}
export interface WeightAdjustment {
  id: string;
  orderId: string;
  merchantId: string;
  currency: Currency;
  invoiceId: string;
  reference: string;
  period: string;
  amount: number;
  settled: number;
  createdAt: string;
  lastMutation: string;
}
export interface MeasurementFile {
  id: string;
  orderId: string;
  name: string;
  size: number;
  contentType: string;
  createdAt: string;
}
export interface MeasurementDetail {
  order: {
    id: string;
    reference: string;
    boxes: number;
    currency: Currency;
    status: string;
    lastMutation: string;
  };
  original: MeasuredPrice;
  current: MeasuredPrice;
  baseId: string;
  reviews: MeasurementReview[];
  hasMore: boolean;
  evidence: MeasurementFile[];
  adjustments: WeightAdjustment[];
  payments: {
    id: string;
    adjustmentId: string;
    amount: number;
    reference: string;
    memo: string;
    createdName: string;
    createdAt: string;
  }[];
}
export function reviewView(r: MeasurementRecord): MeasurementReview {
  const {
    beforeSnapshot,
    afterSnapshot,
    evidenceIds,
    pendingKey: _pending,
    ...rest
  } = r;
  return {
    ...rest,
    before: JSON.parse(beforeSnapshot),
    after: JSON.parse(afterSnapshot),
    evidenceIds: JSON.parse(evidenceIds),
  };
}
