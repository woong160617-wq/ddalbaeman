import type { Currency } from './money';
import type { Direction } from './billing';
import type { RateUnit } from './flights';
import type { WeightAssessment } from './weights/types';
import type { TariffAssessment } from './tariffs/types';
import type { ContractAssessment } from './contracts/types';
export interface Calculation {
  remeasurement?: import('./remeasurements/types').MeasurementBasis;
  contract?: ContractAssessment;
  tariff?: TariffAssessment;
  weight?: WeightAssessment;
  flightId: string;
  code: string;
  origin: string;
  destination: string;
  departureAt: string;
  timezone: string;
  unit: RateUnit;
  unitPrice: number;
  quantity: number;
  amount: number;
}
export interface SettlementLine {
  pendingMeasurement?: boolean;
  adjustmentAmount?: number;
  adjustments?: import('./remeasurements/types').WeightAdjustment[];
  orderId: string;
  reference: string;
  status: string;
  boxes: number;
  weight: number;
  deadline: string;
  flightId: string | null;
  flightCode: string;
  departureAt: string | null;
  amount: number | null;
  calculation: Calculation | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
}
export interface SettlementData {
  partnerId: string;
  partnerName: string;
  direction: Direction;
  currency: Currency;
  period: string;
  generatedAt: string;
  lines: SettlementLine[];
  total: number;
  completedTotal: number;
  unpriced: number;
  eligibleIds: string[];
}
