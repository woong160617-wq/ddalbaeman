import test from 'node:test';
import assert from 'node:assert/strict';
import { nextTask, practiceMove, readPractice } from '../domain/start';
import type { Order, Workspace } from '../domain/types';

void test('practice requires two different boxes for both scans, can resume, and resets without a draft', () => {
  const start = readPractice(null);
  for (const bad of ['', '6:3', '5:-1', '6:0:0', '8:1', '1:2', '{"step": 5}']) {
    assert.equal(readPractice(bad).mask, 0);
  }
  let position = start;
  for (let i = 0; i < 5; i++) position = practiceMove(position, 'next');
  assert.deepEqual(position, { step: 5, mask: 0 });
  assert.deepEqual(practiceMove(position, 'next'), position);
  position = practiceMove(position, 2);
  assert.deepEqual(position, readPractice('5:2'));
  assert.deepEqual(practiceMove(position, 2), position);
  position = practiceMove(readPractice('5:2'), 1);
  assert.deepEqual(position, readPractice('5:3'));
  assert.deepEqual(practiceMove(position, 1), position);
  assert.deepEqual(practiceMove(position, 2), position);
  position = practiceMove(position, 'next');
  assert.deepEqual(position, { step: 6, mask: 0 });
  assert.deepEqual(practiceMove(position, 'back'), { step: 5, mask: 0 });
  position = practiceMove(position, 1);
  assert.deepEqual(position, readPractice('6:1'));
  position = practiceMove(position, 2);
  assert.deepEqual(position, { step: 7, mask: 0 });
  assert.deepEqual(practiceMove(position, 'next'), position);
  assert.deepEqual(practiceMove(position, 'reset'), start);
});

void test('guide skips completed setup and matches an active driver to the selected receiving location', () => {
  const data: Pick<Workspace, 'hubs' | 'orders' | 'partners'> = {
    hubs: [],
    orders: [],
    partners: [],
  };
  const hub = {
    id: 'H',
    name: 'Hub',
    company: 'A',
    address: 'A',
    phone: '12345678',
    cutoff: '22:00',
    timezone: 'Asia/Seoul',
    active: 1,
  };
  const merchant = {
    id: 'M',
    kind: 'merchant' as const,
    name: 'B',
    phone: '12345678',
    address: 'B',
    hubId: 'H',
    vehicle: '',
    capacity: 0,
    available: 1,
    active: 1,
  };
  const driver = {
    ...merchant,
    id: 'D',
    kind: 'driver' as const,
    capacity: 10,
    hubId: 'Z',
  };
  assert.equal(nextTask(data).action, 'hub');
  data.hubs.push({ ...hub, active: 0 });
  assert.equal(nextTask(data).action, 'hub');
  data.hubs = [{ ...hub, id: 'Z' }, hub];
  assert.equal(nextTask(data).action, 'merchant');
  data.partners = [merchant, driver];
  assert.equal(nextTask(data).hub?.id, 'H');
  assert.equal(nextTask(data).action, 'driver');
  driver.hubId = 'H';
  driver.available = 0;
  assert.equal(nextTask(data).action, 'driver');
  driver.available = 1;
  assert.equal(nextTask(data).action, 'create');
  const order = {
    id: '1',
    hubId: 'H',
    status: 'pending',
    boxes: 2,
    pickedCount: 0,
  } as Order;
  data.orders = [
    { ...order, id: '2', status: 'cancelled' },
    { ...order, id: '3', status: 'received' },
    order,
  ];
  assert.equal(nextTask(data).order?.id, '1');
  assert.equal(nextTask(data).step, 4);
  driver.available = 0;
  assert.equal(nextTask(data).action, 'driver');
  order.status = 'assigned';
  order.pickedCount = 1;
  assert.equal(nextTask(data).step, 5);
  order.status = 'picked_up';
  order.pickedCount = 2;
  assert.equal(nextTask(data).step, 6);
  order.status = 'issue';
  assert.equal(nextTask(data).action, 'issue');
  order.status = 'received';
  assert.equal(nextTask(data).step, 7);
});
