import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateCost } from '../domain/costs/allocate';
import {
  allocationInput,
  costInput,
  costKey,
} from '../domain/costs/validation';
import type { AllocationTarget } from '../domain/costs/types';
const target = (id: string, weight = 1, boxes = 1): AllocationTarget => ({
  orderId: id,
  merchantId: 'merchant-' + id,
  merchantName: id,
  reference: id,
  weight,
  boxes,
  revision: 'v1',
});
void test('cost allocation preserves every minor unit with deterministic remainder ties', () => {
  const a = [target('c'), target('a'), target('b')];
  assert.deepEqual(
    allocateCost(100, 'equal', a).map((a) => [a.orderId, a.amount]),
    [
      ['a', 34],
      ['b', 33],
      ['c', 33],
    ],
  );
  assert.deepEqual(
    allocateCost(1, 'equal', a).map((a) => a.amount),
    [1, 0, 0],
  );
  assert.equal(allocateCost(100, 'unallocated', [])[0].merchantId, null);
  assert.equal(allocateCost(77, 'direct', [a[0]])[0].amount, 77);
});
void test('weight and box shares use their distinct physical bases', () => {
  const a = [target('a', 3, 1), target('b', 9, 3)];
  assert.deepEqual(
    allocateCost(101, 'weight', a).map((a) => a.amount),
    [25, 76],
  );
  assert.deepEqual(
    allocateCost(100, 'boxes', [target('a', 9, 3), target('b', 3, 1)]).map(
      (a) => a.amount,
    ),
    [75, 25],
  );
  assert.deepEqual(
    allocateCost(3, 'weight', [target('a', 0.01), target('b', 0.02)]).map(
      (a) => a.amount,
    ),
    [1, 2],
  );
});
void test('allocation avoids floating-point loss for high values and 1000 jobs', () => {
  const rows = Array.from({ length: 1000 }, (_, i) =>
    target(String(i).padStart(4, '0'), (i + 1) * 10.01),
  );
  for (const method of ['weight', 'boxes', 'equal'] as const) {
    const shares = allocateCost(1e12, method, rows);
    assert.equal(
      shares.reduce((n, a) => n + a.amount, 0),
      1e12,
    );
    assert.ok(
      shares.every((a) => Number.isSafeInteger(a.amount) && a.amount >= 0),
    );
    assert.deepEqual(shares, allocateCost(1e12, method, [...rows].reverse()));
  }
});
void test('allocation rejects invalid or duplicate job bases', () => {
  for (const amount of [0, -1, 1.01, 1e12 + 1, NaN])
    assert.throws(() => allocateCost(amount, 'equal', [target('a')]));
  assert.throws(() => allocateCost(1, 'equal', []));
  assert.throws(() => allocateCost(1, 'direct', [target('a'), target('b')]));
  assert.throws(() => allocateCost(1, 'weight', [target('a', 0)]));
  assert.throws(() => allocateCost(1, 'boxes', [target('a', 1, 1.5)]));
  assert.throws(() => allocateCost(1, 'equal', [target('a'), target('a')]));
  assert.throws(() =>
    allocateCost(
      1,
      'equal',
      Array.from({ length: 1001 }, (_, i) => target(String(i))),
    ),
  );
});
void test('cost input normalizes bill references and keeps currency minor units', () => {
  const base = {
    supplierId: '11111111-1111-4111-8111-111111111111',
    flightId: '22222222-2222-4222-8222-222222222222',
    category: 'air',
    documentNo: ' ａｂ-１ ',
    lineNumber: 1,
    period: '2026-09',
    dueDate: '2026-09-30',
    note: '',
    method: 'unallocated',
    scope: 'flight',
    orderIds: [],
  };
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    const c = costInput({ ...base, currency, amount: 10 });
    assert.equal(c.amount, ['CNY', 'USD'].includes(currency) ? 1000 : 10);
    assert.equal(c.documentNo, 'AB-1');
  }
  assert.equal(
    costKey(costInput({ ...base, currency: 'USD', amount: 10 })),
    costKey(
      costInput({ ...base, documentNo: 'AB-1', currency: 'CNY', amount: 1 }),
    ),
  );
  for (const change of [
    { currency: 'EUR' },
    { amount: '10' },
    { amount: 0 },
    { lineNumber: 0 },
    { dueDate: '2026-02-30' },
    { category: 'unknown' },
    { period: '2026-13' },
  ])
    assert.throws(() =>
      costInput({ ...base, currency: 'USD', amount: 10, ...change }),
    );
  assert.throws(() => costInput({ ...base, currency: 'KRW', amount: 0.1 }));
});
void test('allocation scopes cannot silently drop or duplicate selected orders', () => {
  const a = '11111111-1111-4111-8111-111111111111';
  for (const data of [
    { method: 'direct', scope: 'flight', orderIds: [a] },
    { method: 'equal', scope: 'selected', orderIds: [] },
    { method: 'weight', scope: 'flight', orderIds: [a] },
    { method: 'unallocated', scope: 'selected', orderIds: [a] },
    { method: 'boxes', scope: 'selected', orderIds: [a, a] },
    { method: 'typo', scope: 'flight', orderIds: [] },
  ])
    assert.throws(() => allocationInput(data));
  assert.deepEqual(
    allocationInput({ method: 'direct', scope: 'selected', orderIds: [a] })
      .orderIds,
    [a],
  );
});
