import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileHandover, parcelRanges } from '../domain/handover';

const order = {
  id: 'one',
  status: 'assigned' as const,
  boxes: 4,
  weight: 4.5,
  pickedCount: 2,
  receivedCount: 1,
};
const scans = [
  { stage: 'pickup', parcel: 2 },
  { stage: 'pickup', parcel: 4 },
  { stage: 'receive', parcel: 4 },
];
const packing = {
  orderId: 'one',
  grossGrams: 4600,
  boxes: [4, 1, 3, 2].map((parcel) => ({
    parcel,
    grossGrams: 900 + parcel * 100,
  })),
};
void test('handover is invariant to retry and event order, and counts each mixed box once', () => {
  const actual = reconcileHandover(
    order,
    [...scans, ...scans].reverse(),
    packing,
  );
  assert.deepEqual(actual, {
    state: 'checked',
    awaitingPickup: [1, 3],
    awaitingReceipt: [2],
    packing: {
      state: 'checked',
      grossGrams: 4600,
      receivedGrams: 1300,
      differenceGrams: 100,
    },
  });
  assert.equal('packing' in reconcileHandover(order, scans), false);
  assert.deepEqual(reconcileHandover(order, scans, null), {
    state: 'checked',
    awaitingPickup: [1, 3],
    awaitingReceipt: [2],
    packing: { state: 'missing' },
  });
});
void test('unmatched receipt, out-of-range parcel, invalid stage and stale totals require review', () => {
  for (const records of [
    [...scans.slice(0, 2), { stage: 'receive', parcel: 1 }],
    [...scans, { stage: 'pickup', parcel: 5 }],
    [...scans, { stage: 'destination', parcel: 2 }],
    scans.slice(0, 2),
  ])
    assert.deepEqual(reconcileHandover(order, records, packing), {
      state: 'review',
    });
  assert.deepEqual(reconcileHandover({ ...order, status: 'received' }, scans), {
    state: 'review',
  });
});
void test('a different order, duplicate box or invalid gross weight cannot produce a weight', () => {
  for (const invalid of [
    { ...packing, orderId: 'two' },
    { ...packing, grossGrams: 1 },
    { ...packing, boxes: packing.boxes.slice(1) },
    { ...packing, boxes: [packing.boxes[1], ...packing.boxes.slice(1)] },
    {
      ...packing,
      boxes: [{ parcel: 4, grossGrams: NaN }, ...packing.boxes.slice(1)],
    },
  ])
    assert.deepEqual(reconcileHandover(order, scans, invalid), {
      state: 'checked',
      awaitingPickup: [1, 3],
      awaitingReceipt: [2],
      packing: { state: 'review' },
    });
});
void test('maximum order: compact ranges preserve gaps and endpoints', () => {
  const result = reconcileHandover({ ...order, boxes: 300 }, scans);
  assert.ok(result.state === 'checked');
  assert.equal(parcelRanges(result.awaitingPickup), '1, 3, 5–300');
  assert.equal(parcelRanges(result.awaitingReceipt), '2');
  assert.equal(parcelRanges([]), '');
});
