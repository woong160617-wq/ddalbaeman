import test from 'node:test';
import assert from 'node:assert/strict';
import {
  simulatedFleet,
  selectUnit,
  active,
  type Scenario,
  type Run,
} from '../domain/robots';

function mission(scenario: Scenario): Run {
  return {
    id: 'A',
    orderId: null,
    reference: 'SIM',
    robot: 'SIM-01',
    boxes: 2,
    weight: 4,
    loaded: 2,
    phase: 'moving',
    scenario,
    reason: 'none',
    started: 100000,
    progress: 0,
    failures: 0,
    pin: '',
    revision: '1',
    created: 100000,
    updated: 100000,
  };
}
void test('dispatch checks weight and count independently and skips busy units', () => {
  assert.equal(selectUnit({ boxes: 2, weight: 8 }, [])?.id, 'SIM-01');
  assert.equal(selectUnit({ boxes: 3, weight: 1 }, [])?.id, 'SIM-02');
  assert.equal(selectUnit({ boxes: 1, weight: 31 }, [])?.id, 'SIM-03');
  assert.equal(selectUnit({ boxes: 6, weight: 8 }, ['SIM-02'])?.id, 'SIM-03');
  assert.equal(selectUnit({ boxes: 13, weight: 1 }, []), undefined);
  assert.equal(selectUnit({ boxes: 2, weight: 81 }, []), undefined);
});
void test('server clock determines movement and deadlines even after a sleeping tab', () => {
  const normal = mission('normal'),
    sample = (ms: number, run = normal) =>
      simulatedFleet.position(run, run.started + ms);
  assert.equal(sample(-100).progress, 0);
  assert.equal(sample(14999).phase, 'moving');
  assert.equal(sample(15000).phase, 'arrived');
  assert.equal(sample(104999).phase, 'arrived');
  assert.equal(sample(105000).reason, 'timeout');
  assert.equal(
    sample(600000, { ...normal, phase: 'loading' }).reason,
    'expired',
  );
  const lost = mission('offline');
  assert.equal(sample(4999, lost).phase, 'moving');
  assert.equal(sample(5000, lost).phase, 'waiting');
  assert.equal(sample(10000, lost).reason, 'offline');
  const delay = mission('delay');
  assert.equal(sample(8500, delay).phase, 'waiting');
  assert.equal(sample(9000, delay).phase, 'moving');
  assert.equal(sample(18999, delay).phase, 'moving');
  assert.equal(sample(19000, delay).phase, 'arrived');
  for (const phase of ['verified', 'human', 'cancelled', 'changed'] as const) {
    assert.equal(active(phase), false);
    assert.equal(sample(800000, { ...normal, phase }).phase, phase);
  }
});
void test('fixed four-scenario matrix across 25 different polling intervals each', () => {
  const counts = { arrived: 0, stopped: 0 };
  for (const scenario of ['normal', 'delay', 'blocked', 'offline'] as const) {
    for (let i = 1; i <= 25; i++) {
      let r = mission(scenario);
      for (let elapsed = 0; elapsed < 30000; elapsed += i * 150) {
        const position = simulatedFleet.position(r, r.started + elapsed);
        assert.ok(position.progress >= r.progress);
        r = { ...r, ...position };
      }
      if (r.phase === 'stopped' || r.phase === 'arrived') counts[r.phase]++;
      assert.equal(
        r.phase,
        scenario === 'normal' || scenario === 'delay' ? 'arrived' : 'stopped',
      );
      assert.equal(
        r.reason,
        scenario === 'normal' || scenario === 'delay' ? 'none' : scenario,
      );
    }
  }
  assert.deepEqual(counts, { arrived: 50, stopped: 50 });
});
