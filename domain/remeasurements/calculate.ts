import { bookingCharge, charge, type FlightBooking } from '../flights';
import { contractCharge } from '../contracts/calculate';
import { assessWeight } from '../weights/calculate';
import { scaledNumber, validateMeasurements } from '../weights/validation';
import { defaultWeightPolicy } from '../weights/types';
import { assessTariff } from '../tariffs/calculate';
import { defaultTariffPolicy } from '../tariffs/types';
import type { MeasuredPrice } from './types';

// Reuse the intake snapshots, including expired contracts and the original fuel period.
// Warehouse remeasurement never selects today's rate or changes the driver's pickup price.
export function remeasure(
  b: FlightBooking,
  boxes: number,
  input: Record<string, unknown>,
): MeasuredPrice {
  const actualKg = scaledNumber(
    input.weight,
    '실측 실중량(kg)',
    0.01,
    30000,
    100,
  );
  const measurements = validateMeasurements(
    input.measurements,
    boxes,
    actualKg,
  );
  const original = bookingCharge(b, 'receivable');
  const w = original.weight;
  const weight = assessWeight(
    w?.policy || defaultWeightPolicy,
    actualKg,
    measurements,
    {
      name: w?.policyName || '접수 실중량 기준',
      validFrom: w?.validFrom || null,
      validUntil: w?.validUntil || null,
    },
    w?.pricedAt || b.createdAt,
  );
  const base = original.contract
    ? contractCharge(
        original.contract,
        weight.chargeableKg,
        boxes,
        w?.pricedAt || b.createdAt,
      )
    : charge(original.unit, original.unitPrice, weight.chargeableKg, boxes);
  const t = original.tariff;
  const tariff = assessTariff(
    base.amount,
    t
      ? {
          minimumAmount: t.minimumAmount,
          fuelMode: t.fuelMode,
          periods: t.period ? [t.period] : [],
        }
      : defaultTariffPolicy(),
    t?.pricedAt || b.createdAt,
  );
  return {
    weight: actualKg,
    measurements,
    charge: { ...base, weight, tariff, amount: tariff.totalAmount },
  };
}
