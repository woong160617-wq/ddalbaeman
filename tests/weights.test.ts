import test from 'node:test';
import assert from 'node:assert/strict';
import { assessWeight } from '../domain/weights/calculate';
import {
  defaultWeightRules,
  type BoxMeasurement,
  type WeightPolicy,
} from '../domain/weights/types';
import {
  assertWeightWindow,
  readWeightRules,
  scaledNumber,
  validateMeasurements,
  validateWeightRules,
} from '../domain/weights/validation';
import { charge } from '../domain/flights';
import {
  weightCsvCells,
  weightCsvHeaders,
} from '../domain/weights/presentation';

const rules = defaultWeightRules();
const stamp = '2026-09-05T14:00:00.000Z';
const greater: WeightPolicy = {
  basis: 'greater',
  divisor: 5000,
  aggregation: 'piece',
  roundingKg: 0.5,
};
const crossover: BoxMeasurement[] = [
  { count: 1, weightKg: 1, lengthCm: 30, widthCm: 30, heightCm: 30 },
  { count: 1, weightKg: 10, lengthCm: 10, widthCm: 10, heightCm: 10 },
];
void test('per-piece charge preserves crossover of dense and light boxes; shipment mode differs', () => {
  const piece = assessWeight(greater, 11, crossover, rules, stamp);
  assert.equal(piece.volumetricKg, 5.6);
  assert.equal(piece.volumeM3, 0.028);
  assert.equal(piece.chargeableKg, 15.5);
  assert.equal(
    assessWeight(
      { ...greater, aggregation: 'shipment' },
      11,
      crossover,
      rules,
      stamp,
    ).chargeableKg,
    11,
  );
  assert.equal(
    assessWeight(rules.driver, 11, crossover, rules, stamp).chargeableKg,
    11,
  );
});
void test('decimal dimension thresholds round upward exactly without floating-point overcharge', () => {
  const p = { ...greater, roundingKg: 0.1 };
  const row = {
    count: 1,
    weightKg: 0.01,
    lengthCm: 10,
    widthCm: 10,
    heightCm: 15,
  };
  assert.equal(assessWeight(p, 0.01, [row], rules, stamp).chargeableKg, 0.3);
  assert.equal(
    assessWeight(p, 0.01, [{ ...row, heightCm: 15.1 }], rules, stamp)
      .chargeableKg,
    0.4,
  );
  assert.equal(
    assessWeight(
      { ...p, roundingKg: 0.01 },
      0.01,
      [{ ...row, heightCm: 15.1 }],
      rules,
      stamp,
    ).chargeableKg,
    0.31,
  );
});
void test('repeated boxes are rounded individually in piece mode', () => {
  const row = {
    count: 3,
    weightKg: 0.11,
    lengthCm: 1,
    widthCm: 1,
    heightCm: 1,
  };
  assert.equal(
    assessWeight(greater, 0.33, [row], rules, stamp).chargeableKg,
    1.5,
  );
  assert.equal(
    assessWeight(
      { ...greater, aggregation: 'shipment' },
      0.33,
      [row],
      rules,
      stamp,
    ).chargeableKg,
    0.5,
  );
});
void test('service divisor and repeated quantity affect CBM and chargeable kg', () => {
  const row = {
    count: 1,
    weightKg: 2,
    lengthCm: 60,
    widthCm: 40,
    heightCm: 40,
  };
  assert.equal(
    assessWeight(greater, 2, [row], rules, stamp).chargeableKg,
    19.5,
  );
  const changed = assessWeight(
    { ...greater, divisor: 6000 },
    2,
    [row],
    rules,
    stamp,
  );
  assert.equal(changed.chargeableKg, 16);
  assert.equal(changed.volumeM3, 0.096);
});
void test('legacy defaults retain actual weight and missing measurements; insufficient data is rejected', () => {
  assert.deepEqual(readWeightRules('{}'), rules);
  assert.equal(
    assessWeight(rules.merchant, 1.25, [], rules, stamp).chargeableKg,
    1.25,
  );
  assert.throws(() => assessWeight(greater, 1.25, [], rules, stamp));
  assert.throws(() =>
    assessWeight(
      { ...rules.merchant, aggregation: 'piece' },
      1.25,
      [],
      rules,
      stamp,
    ),
  );
});
void test('measurement validation rejects mismatched totals, partial data, precision and oversized groups', () => {
  assert.deepEqual(validateMeasurements(crossover, 2, 11), crossover);
  assert.throws(() => validateMeasurements(crossover, 3, 11));
  assert.throws(() => validateMeasurements(crossover, 2, 12));
  for (const patch of [
    { count: 1.5 },
    { weightKg: 1.001 },
    { lengthCm: 30.01 },
    { lengthCm: 0 },
    { widthCm: null },
    { heightCm: undefined },
  ]) {
    assert.throws(() =>
      validateMeasurements([{ ...crossover[0], ...patch }], 1, 1),
    );
  }
  assert.throws(() =>
    validateMeasurements(Array(51).fill(crossover[0]), 51, 51),
  );
  assert.throws(() => scaledNumber(1.001, 'kg', 0.01, 30000, 100));
});
void test('rate windows include start and exclude end; invalid or unrecognized policies fail closed', () => {
  const window = { validFrom: stamp, validUntil: '2026-09-05T15:00:00.000Z' };
  assert.doesNotThrow(() => assertWeightWindow(window, stamp));
  assert.throws(() => assertWeightWindow(window, '2026-09-05T13:59:59.999Z'));
  assert.throws(() => assertWeightWindow(window, window.validUntil));
  assert.throws(() =>
    validateWeightRules({ ...rules, validFrom: stamp, validUntil: stamp }),
  );
  for (const patch of [
    { divisor: 0 },
    { divisor: 5000.5 },
    { roundingKg: 0 },
    { roundingKg: 0.3 },
    { basis: 'volumetric-only' },
    { aggregation: 'unknown' },
  ]) {
    assert.throws(() =>
      validateWeightRules({ ...rules, merchant: { ...greater, ...patch } }),
    );
  }
  assert.throws(() => validateWeightRules(null));
});
void test('assessment freezes policy, exports audit basis, and money rounds in minor units', () => {
  const p = { ...greater };
  const result = assessWeight(p, 11, crossover, rules, stamp);
  p.divisor = 6000;
  assert.equal(result.policy.divisor, 5000);
  assert.equal(weightCsvCells(result).length, weightCsvHeaders.length);
  assert.equal(weightCsvCells(undefined).length, weightCsvHeaders.length);
  assert.equal(charge('kg', 125, result.chargeableKg, 2).amount, 1938);
  assert.equal(charge('kg', 255, result.chargeableKg, 2).amount, 3953);
  assert.throws(() => charge('kg', 1e12, result.chargeableKg, 2));
});
