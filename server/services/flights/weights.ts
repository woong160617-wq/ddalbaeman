import type { FlightRate } from '@/domain/flights';
import { charge } from '@/domain/flights';
import type { BoxMeasurement } from '@/domain/weights/types';
import { defaultWeightPolicy, needsMeasurements } from '@/domain/weights/types';
import {
  assertWeightWindow,
  readWeightRules,
  scaledNumber,
  validateMeasurements,
} from '@/domain/weights/validation';
import { assessWeight } from '@/domain/weights/calculate';
import { number } from '@/domain/validation';

export function quoteFlightWeight(
  rate: FlightRate,
  data: Record<string, unknown>,
  pricedAt: string,
) {
  const rules = readWeightRules(rate.weightRules);
  assertWeightWindow(rules, pricedAt);
  const actualKg = scaledNumber(data.weight, '총 실중량(kg)', 0.01, 30000, 100);
  const boxes = number(data.boxes, '박스 수', 1, 300, true);
  const measurements = validateMeasurements(data.measurements, boxes, actualKg);
  const merchantWeight = assessWeight(
    rate.merchantUnit === 'kg' ? rules.merchant : defaultWeightPolicy,
    actualKg,
    measurements,
    rules,
    pricedAt,
  );
  const driverWeight = assessWeight(
    rate.driverUnit === 'kg' ? rules.driver : defaultWeightPolicy,
    actualKg,
    measurements,
    rules,
    pricedAt,
  );
  return {
    measurements,
    weightSnapshot: { merchant: merchantWeight, driver: driverWeight },
    merchant: {
      ...charge(
        rate.merchantUnit,
        rate.merchantRate,
        merchantWeight.chargeableKg,
        boxes,
      ),
      weight: merchantWeight,
    },
    driver: {
      ...charge(
        rate.driverUnit,
        rate.driverRate,
        driverWeight.chargeableKg,
        boxes,
      ),
      weight: driverWeight,
    },
  };
}
export function visibleWeightRules(rate: FlightRate, role: string) {
  const { merchant, driver, ...common } = readWeightRules(rate.weightRules);
  return {
    weightRules: {
      ...common,
      ...(role !== 'driver' ? { merchant } : {}),
      ...(role !== 'merchant' ? { driver } : {}),
    },
    requiresMeasurements:
      (rate.merchantUnit === 'kg' && needsMeasurements(merchant)) ||
      (rate.driverUnit === 'kg' && needsMeasurements(driver)),
  };
}
export function readBookingMeasurements(json?: string): BoxMeasurement[] {
  return json ? JSON.parse(json) : [];
}
