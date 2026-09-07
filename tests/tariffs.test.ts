import test from 'node:test';
import assert from 'node:assert/strict';
import { assessTariff } from '../domain/tariffs/calculate';
import {
  defaultTariffPolicy,
  defaultTariffRules,
  type TariffPolicy,
} from '../domain/tariffs/types';
import {
  readTariffRules,
  validateTariffRules,
} from '../domain/tariffs/validation';
import {
  tariffCsvCells,
  tariffCsvHeaders,
} from '../domain/tariffs/presentation';
import { tariffDraft, tariffRulesFromDraft } from '../features/tariffs/draft';

const stamp = '2026-09-06T00:00:00.000Z';
const period = {
  label: '확정 계약',
  validFrom: '2026-09-01T00:00:00.000Z',
  validUntil: '2026-09-07T00:00:00.000Z',
  basisPoints: 1250,
  source: '시험용 계약, 운송사 실요율 아님',
};
const policy: TariffPolicy = {
  minimumAmount: 10000,
  fuelMode: 'separate',
  periods: [period],
};

void test('minimum applies per shipment before fuel, with a frozen breakdown', () => {
  const result = assessTariff(6000, policy, stamp);
  assert.equal(result.minimumTopUp, 4000);
  assert.equal(result.freightAmount, 10000);
  assert.equal(result.fuelAmount, 1250);
  assert.equal(result.totalAmount, 11250);
  assert.equal(assessTariff(12000, policy, stamp).totalAmount, 13500);
  const clone = structuredClone(policy);
  const frozen = assessTariff(6000, clone, stamp);
  clone.periods[0].basisPoints = 5000;
  clone.minimumAmount = 1;
  assert.deepEqual(frozen, result);
});
void test('integer fuel rounding handles half minor-units and limits', () => {
  const half: TariffPolicy = {
    ...policy,
    minimumAmount: 0,
    periods: [{ ...period, basisPoints: 5000 }],
  };
  assert.equal(assessTariff(1, half, stamp).totalAmount, 2);
  assert.equal(assessTariff(101, half, stamp).fuelAmount, 51);
  assert.equal(assessTariff(0, half, stamp).totalAmount, 0);
  assert.throws(() => assessTariff(1e12, half, stamp), /한도/);
  assert.equal(
    assessTariff(1e12, defaultTariffPolicy(), stamp).totalAmount,
    1e12,
  );
});
void test('fuel schedules switch at an exact instant across time zones and fail on gaps', () => {
  const rules = validateTariffRules({
    ...defaultTariffRules(),
    merchant: {
      ...policy,
      periods: [
        {
          ...period,
          validFrom: '2026-09-07T09:00:00+09:00',
          validUntil: '2026-09-08T08:00:00+08:00',
          basisPoints: 2000,
        },
        period,
      ],
    },
  });
  assert.equal(
    assessTariff(10000, rules.merchant, '2026-09-06T23:59:59.999Z').fuelAmount,
    1250,
  );
  assert.equal(
    assessTariff(10000, rules.merchant, '2026-09-07T00:00:00Z').fuelAmount,
    2000,
  );
  for (const instant of ['2026-08-31T23:59:59.999Z', '2026-09-08T00:00:00Z'])
    assert.throws(
      () => assessTariff(10000, rules.merchant, instant),
      /기간이 없습니다/,
    );
});
void test('legacy and inclusive rates avoid a second fuel charge; explicit zero percent is valid', () => {
  assert.deepEqual(readTariffRules('{}'), defaultTariffRules());
  assert.deepEqual(readTariffRules(), defaultTariffRules());
  assert.equal(assessTariff(3500, defaultTariffPolicy(), stamp).fuelAmount, 0);
  const zero = { ...policy, periods: [{ ...period, basisPoints: 0 }] };
  assert.equal(assessTariff(6000, zero, stamp).totalAmount, 10000);
});
void test('reject ambiguous, overlapping, excessive and malformed rate policies', () => {
  const wrap = (p: unknown) => ({ ...defaultTariffRules(), merchant: p });
  for (const p of [
    null,
    { ...policy, minimumAmount: -1 },
    { ...policy, minimumAmount: 0.1 },
    { ...policy, periods: [] },
    { ...policy, fuelMode: 'included' },
    { ...policy, periods: [period, period] },
    { ...policy, periods: Array(25).fill(period) },
    ...[-1, 10001, 12.5, NaN].map((basisPoints) => ({
      ...policy,
      periods: [{ ...period, basisPoints }],
    })),
    { ...policy, periods: [{ ...period, source: '' }] },
    { ...policy, periods: [{ ...period, validFrom: '2026-09-01' }] },
    { ...policy, periods: [{ ...period, validUntil: period.validFrom }] },
  ])
    assert.throws(() => validateTariffRules(wrap(p)));
  assert.throws(() => validateTariffRules(null));
  assert.throws(() =>
    validateTariffRules({ ...defaultTariffRules(), version: 2 }),
  );
});
void test('four-currency admin input round-trips without scaling the percentage or losing precision', () => {
  for (const currency of ['KRW', 'CNY', 'USD', 'VND'] as const) {
    const rules = { ...defaultTariffRules(), merchant: policy };
    const draft = tariffDraft(rules, currency, 'Asia/Shanghai');
    assert.equal(
      draft.merchant.minimum,
      currency === 'KRW' || currency === 'VND' ? '10000' : '100',
    );
    assert.equal(draft.merchant.periods[0].percent, '12.5');
    assert.deepEqual(
      tariffRulesFromDraft(draft, currency, 'Asia/Shanghai'),
      rules,
    );
    const cells = tariffCsvCells(assessTariff(6000, policy, stamp), currency);
    assert.equal(cells.length, tariffCsvHeaders.length);
    assert.equal(
      cells[6],
      currency === 'KRW' || currency === 'VND' ? 1250 : 12.5,
    );
  }
  assert.equal(tariffCsvCells().length, tariffCsvHeaders.length);
  const blank = tariffDraft(undefined, 'USD', 'Asia/Seoul');
  blank.merchant.minimum = '';
  assert.throws(() => tariffRulesFromDraft(blank, 'USD', 'Asia/Seoul'));
  const invalid = tariffDraft(
    { version: 1, merchant: policy },
    'KRW',
    'Asia/Seoul',
  );
  invalid.merchant.periods[0].percent = '12.555';
  assert.throws(() => tariffRulesFromDraft(invalid, 'KRW', 'Asia/Seoul'));
});
