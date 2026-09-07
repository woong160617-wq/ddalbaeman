import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consolInput,
  moveInput,
  orderSelection,
  validateRoute,
} from '../domain/consols/validation';
import type { Flight } from '../domain/flights';
const a = '11111111-1111-4111-8111-111111111111',
  b = '22222222-2222-4222-8222-222222222222';
void test('consol identifiers normalize and order membership cannot duplicate', () => {
  assert.equal(
    consolInput({
      flightId: a,
      number: ' ｃ-１ ',
      provider: '광저우 콘솔',
      note: '',
    }).number,
    'C-1',
  );
  assert.deepEqual(orderSelection([b, a]), [a, b]);
  for (const v of [[], [a, a], Array(101).fill(a), ['bad']])
    assert.throws(() => orderSelection(v));
});
void test('rollover requires positive ground confirmation and a different target', () => {
  const valid = {
    sourceFlightId: a,
    targetFlightId: b,
    orderIds: [a],
    reason: '미탑재',
    offloadConfirmed: true,
  };
  assert.equal(moveInput(valid).reason, '미탑재');
  for (const patch of [
    { offloadConfirmed: false },
    { offloadConfirmed: 'true' },
    { targetFlightId: a },
    { reason: '' },
  ])
    assert.throws(() => moveInput({ ...valid, ...patch }));
});
void test('rollover keeps the same route and hub, goes later, and respects cutoff', () => {
  const source = {
      id: a,
      origin: 'CAN',
      destination: 'ICN',
      hubId: a,
      departureAt: '2026-09-10T12:00:00.000Z',
    } as Flight,
    target = {
      ...source,
      id: b,
      status: 'open',
      cutoffAt: '2026-09-11T10:00:00.000Z',
      departureAt: '2026-09-11T12:00:00.000Z',
    } as Flight;
  validateRoute(source, target, '2026-09-11T09:59:59.999Z');
  for (const patch of [
    { id: a },
    { hubId: b },
    { origin: 'PVG' },
    { destination: 'HAN' },
    { status: 'closed' },
    { status: 'departed' },
    { status: 'cancelled' },
    { departureAt: source.departureAt },
  ])
    assert.throws(() =>
      validateRoute(
        source,
        { ...target, ...patch } as Flight,
        '2026-09-11T09:00:00.000Z',
      ),
    );
  assert.throws(() => validateRoute(source, target, target.cutoffAt));
});
