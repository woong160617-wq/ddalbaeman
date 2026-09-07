import type { Currency } from './money';
import { ensure } from './validation';
import type { MerchantContract, ContractAssessment } from './contracts/types';
import type {
  TariffAssessment,
  TariffSnapshot,
  VisibleTariffRules,
} from './tariffs/types';
import type {
  BoxMeasurement,
  VisibleWeightRules,
  WeightAssessment,
  WeightSnapshot,
} from './weights/types';
export type RateUnit = 'kg' | 'box' | 'order';
export type FlightStatus = 'open' | 'closed' | 'departed' | 'cancelled';
export const rateUnits = [
  { value: 'kg', label: 'kg당' },
  { value: 'box', label: '박스당' },
  { value: 'order', label: '건당' },
];
export const flightStatuses = [
  { value: 'open', label: '접수 중' },
  { value: 'closed', label: '접수 마감' },
  { value: 'departed', label: '출발 완료' },
  { value: 'cancelled', label: '운항 취소' },
];
export const flightZones = [
  { value: 'Asia/Seoul', label: '한국 (UTC+9)' },
  { value: 'Asia/Shanghai', label: '중국 (UTC+8)' },
  { value: 'Asia/Ho_Chi_Minh', label: '베트남 (UTC+7)' },
];
export interface Flight {
  id: string;
  code: string;
  airline: string;
  origin: string;
  destination: string;
  departureAt: string;
  arrivalAt: string;
  cutoffAt: string;
  timezone: string;
  hubId: string;
  status: FlightStatus;
  note: string;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface Charge {
  remeasurement?: import('./remeasurements/types').MeasurementBasis;
  contract?: ContractAssessment;
  tariff?: TariffAssessment;
  weight?: WeightAssessment;
  unit: RateUnit;
  unitPrice: number;
  quantity: number;
  amount: number;
}
export interface FlightRate {
  tariffRules?: string;
  weightRules?: string;
  id: string;
  flightId: string;
  currency: Currency;
  merchantUnit: RateUnit;
  merchantRate: number;
  driverUnit: RateUnit;
  driverRate: number;
  revision: string;
  updatedAt: string;
}
export interface VisibleRate {
  contract?: MerchantContract;
  tariffRules?: VisibleTariffRules;
  weightRules?: VisibleWeightRules;
  requiresMeasurements?: boolean;
  id: string;
  currency: Currency;
  revision: string;
  merchant?: Pick<Charge, 'unit' | 'unitPrice'>;
  driver?: Pick<Charge, 'unit' | 'unitPrice'>;
}
export interface FlightRow extends Flight {
  alerts?: { id: string; title: string; severity: string }[];
  rates: VisibleRate[];
  orderCount: number;
  boxes: number;
  received: number;
}
export interface FlightBooking {
  contractSnapshot?: string;
  tariffSnapshot?: string;
  weightSnapshot?: string;
  measurements?: string;
  orderId: string;
  flightId: string;
  rateId: string;
  currency: Currency;
  code: string;
  origin: string;
  destination: string;
  departureAt: string;
  timezone: string;
  merchantUnit: RateUnit;
  merchantRate: number;
  merchantQuantity: number;
  merchantAmount: number;
  driverUnit: RateUnit;
  driverRate: number;
  driverQuantity: number;
  driverAmount: number;
  createdAt: string;
}
export interface OrderFlight {
  bookedCode?: string;
  moved?: boolean;
  measurements?: BoxMeasurement[];
  id: string;
  code: string;
  origin: string;
  destination: string;
  departureAt: string;
  arrivalAt: string;
  cutoffAt: string;
  timezone: string;
  status: FlightStatus;
  merchant?: Charge;
  driver?: Charge;
}
export function rateUnit(value: unknown): RateUnit {
  ensure(
    value === 'kg' || value === 'box' || value === 'order',
    'kg·박스·건 단가를 선택하세요.',
  );
  return value;
}
export function charge(
  unit: RateUnit,
  unitPrice: number,
  weight: number,
  boxes: number,
): Charge {
  const quantity = unit === 'kg' ? weight : unit === 'box' ? boxes : 1;
  // Integer hundredths of kg and BigInt avoid floating-point half-cent rounding errors.
  const scaled = Math.round(quantity * 100);
  ensure(
    Number.isSafeInteger(unitPrice) &&
      unitPrice >= 0 &&
      Number.isSafeInteger(scaled) &&
      scaled > 0,
    '단가와 물량을 확인하세요.',
  );
  const amount = Number(
    (BigInt(unitPrice) * BigInt(scaled) + BigInt(50)) / BigInt(100),
  );
  ensure(
    Number.isSafeInteger(amount) && amount <= 1e12,
    '오더 금액 한도를 초과했습니다.',
  );
  return { unit, unitPrice, quantity: scaled / 100, amount };
}
export function bookingCharge(
  b: FlightBooking,
  direction: 'receivable' | 'payable',
): Charge {
  const weights: Partial<WeightSnapshot> = b.weightSnapshot
    ? JSON.parse(b.weightSnapshot)
    : {};
  const tariffs: Partial<TariffSnapshot> = b.tariffSnapshot
    ? JSON.parse(b.tariffSnapshot)
    : {};
  const contract: ContractAssessment | null =
    b.contractSnapshot && b.contractSnapshot !== '{}'
      ? JSON.parse(b.contractSnapshot)
      : null;
  return direction === 'receivable'
    ? {
        unit: b.merchantUnit,
        unitPrice: b.merchantRate,
        quantity: b.merchantQuantity,
        amount: b.merchantAmount,
        ...(weights.merchant ? { weight: weights.merchant } : {}),
        ...(tariffs.merchant ? { tariff: tariffs.merchant } : {}),
        ...(contract ? { contract } : {}),
      }
    : {
        unit: b.driverUnit,
        unitPrice: b.driverRate,
        quantity: b.driverQuantity,
        amount: b.driverAmount,
        ...(weights.driver ? { weight: weights.driver } : {}),
        ...(tariffs.driver ? { tariff: tariffs.driver } : {}),
      };
}
