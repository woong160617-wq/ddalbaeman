import test from 'node:test';
import assert from 'node:assert/strict';
import { remeasure } from '../domain/remeasurements/calculate';
import { assessWeight } from '../domain/weights/calculate';
import { defaultWeightRules } from '../domain/weights/types';
import { assessTariff } from '../domain/tariffs/calculate';
import { contractCharge } from '../domain/contracts/calculate';
import type { FlightBooking } from '../domain/flights';
import type { MerchantContract } from '../domain/contracts/types';
const stamp = '2025-01-15T01:00:00.000Z';
function booking() {
  const rules = defaultWeightRules();
  const weight = assessWeight(rules.merchant, 10, [], rules, stamp);
  const contract: MerchantContract = {
    id: 'contract',
    flightId: 'flight',
    merchantId: 'merchant',
    name: '기간 종료된 접수 계약',
    currency: 'KRW',
    unit: 'kg',
    tiers: [
      { upTo: 10, unitPrice: 100 },
      { upTo: null, unitPrice: 80 },
    ],
    active: 1,
    validFrom: '2025-01-01T00:00:00.000Z',
    validUntil: '2025-02-01T00:00:00.000Z',
    revision: 'rev',
    createdAt: stamp,
    updatedAt: stamp,
  };
  const tariff = assessTariff(
    1000,
    {
      minimumAmount: 900,
      fuelMode: 'separate',
      periods: [
        {
          label: '접수월',
          validFrom: contract.validFrom,
          validUntil: contract.validUntil,
          basisPoints: 1000,
          source: '사내 요율',
        },
      ],
    },
    stamp,
  );
  return {
    createdAt: stamp,
    merchantUnit: 'kg',
    merchantRate: 100,
    merchantQuantity: 10,
    merchantAmount: 1100,
    weightSnapshot: JSON.stringify({ merchant: weight }),
    tariffSnapshot: JSON.stringify({ merchant: tariff }),
    contractSnapshot: JSON.stringify(
      contractCharge(contract, 10, 1, stamp).contract,
    ),
  } as FlightBooking;
}
void test('remeasurement keeps expired intake contract, its full tiers, minimum and fuel period', () => {
  const b = booking(),
    before = JSON.stringify(b);
  assert.equal(remeasure(b, 1, { weight: 20 }).charge.amount, 1760);
  assert.equal(remeasure(b, 1, { weight: 5 }).charge.amount, 990);
  assert.equal(
    remeasure(b, 1, { weight: 10.01 }).charge.contract?.bandIndex,
    1,
  );
  assert.equal(remeasure(b, 1, { weight: 20 }).charge.tariff?.pricedAt, stamp);
  assert.equal(JSON.stringify(b), before);
});
void test('warehouse dimensions reuse per-piece volumetric and upward rounding rules', () => {
  const b = booking(),
    rules = defaultWeightRules();
  const policy = {
    ...rules.merchant,
    basis: 'greater' as const,
    aggregation: 'piece' as const,
    roundingKg: 0.5,
  };
  const rows = [
    { count: 1, weightKg: 1, lengthCm: 30, widthCm: 30, heightCm: 30 },
    { count: 1, weightKg: 10, lengthCm: 10, widthCm: 10, heightCm: 10 },
  ];
  b.weightSnapshot = JSON.stringify({
    merchant: assessWeight(policy, 11, rows, rules, stamp),
  });
  const result = remeasure(b, 2, { weight: 11, measurements: rows });
  assert.equal(result.charge.weight?.chargeableKg, 15.5);
  assert.equal(result.charge.amount, 1364);
  assert.throws(() => remeasure(b, 2, { weight: 11 }));
  assert.throws(() => remeasure(b, 1, { weight: 11, measurements: rows }));
  assert.throws(() => remeasure(b, 2, { weight: 10, measurements: rows }));
});
void test('legacy booking, fixed box price and invalid precision remain deterministic', () => {
  const b = {
    createdAt: stamp,
    merchantUnit: 'kg',
    merchantRate: 255,
    merchantQuantity: 1,
    merchantAmount: 255,
  } as FlightBooking;
  assert.equal(remeasure(b, 1, { weight: 1.5 }).charge.amount, 383);
  assert.equal(
    remeasure({ ...b, merchantUnit: 'box' }, 2, { weight: 9.99 }).charge.amount,
    510,
  );
  for (const weight of [0, -1, 1.001, 30000.01, NaN, '1'])
    assert.throws(() => remeasure(b, 1, { weight }));
});
