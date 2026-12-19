import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blocked,
  carryMode,
  carryRoom,
  chooseDriver,
  coarse,
  distanceKm,
  place,
  heldLoad,
  rankOffers,
} from '../domain/dispatch';

const now = Date.parse('2026-12-19T03:00:00.000Z');
const at = (minutes: number) => new Date(now + minutes * 60000).toISOString();
const job = (id: string, merchantId: string, extra = {}) => ({
  id,
  merchantId,
  boxes: 1,
  weight: 2,
  deadline: at(300),
  pickupAt: at(-10),
  createdAt: at(-30),
  ...extra,
});
const held = (merchantId: string, extra = {}) => ({
  driverId: 'D',
  status: 'assigned' as const,
  merchantId,
  boxes: 1,
  weight: 2,
  pickedCount: 0,
  ...extra,
});
const walker = { id: 'D', capacity: 100, mode: 'walk' };

void test('carrying room follows the way a courier moves and what is already held', () => {
  assert.equal(carryMode('transit'), 'transit');
  assert.equal(carryMode('rocket'), '');
  assert.equal(carryMode(undefined), '');
  assert.deepEqual(
    carryRoom({ capacity: 100, mode: 'walk' }, { boxes: 0, weight: 0 }),
    { boxes: 2, kg: 10 },
  );
  assert.deepEqual(
    carryRoom({ capacity: 1, mode: 'bike' }, { boxes: 0, weight: 5 }),
    { boxes: 1, kg: 15 },
  );
  // Without a chosen mode, and for cars, only the registered box capacity applies.
  for (const mode of ['', 'car', undefined])
    assert.deepEqual(
      carryRoom({ capacity: 30, mode }, { boxes: 4, weight: 900 }),
      {
        boxes: 26,
        kg: null,
      },
    );
  assert.deepEqual(
    heldLoad(
      [
        { driverId: 'D', status: 'assigned', boxes: 1, weight: 2.5 },
        { driverId: 'D', status: 'issue', boxes: 2, weight: 1 },
        { driverId: 'D', status: 'received', boxes: 9, weight: 9 },
        { driverId: 'D', status: 'cancelled', boxes: 9, weight: 9 },
        { driverId: 'E', status: 'assigned', boxes: 9, weight: 9 },
        { driverId: null, status: 'pending', boxes: 9, weight: 9 },
      ],
      'D',
    ),
    { boxes: 3, weight: 3.5 },
  );
  const room = carryRoom(walker, { boxes: 1, weight: 9.7 });
  assert.equal(blocked({ boxes: 1, weight: 0.3 }, room), '');
  assert.equal(blocked({ boxes: 1, weight: 0.31 }, room), 'weight');
  assert.equal(blocked({ boxes: 2, weight: 0.1 }, room), 'boxes');
});

void test('open jobs: same-stop bundles first, unfit jobs last and never hidden', () => {
  const offers = [
    job('late', 'M1', { deadline: at(900) }),
    job('soon', 'M2', { deadline: at(90) }),
    job('bundle', 'M3', { deadline: at(900) }),
    job('heavy', 'M4', { weight: 9, deadline: at(30) }),
    job('big', 'M5', { boxes: 2, deadline: at(20) }),
    job('later', 'M6', { pickupAt: at(120), deadline: at(200) }),
  ];
  const ranked = rankOffers({
    driver: walker,
    offers,
    orders: [
      held('M3'),
      // Another courier's or finished work must not create a bundle or use room.
      held('M1', { driverId: 'E' }),
      held('M1', { status: 'received' }),
    ],
    now,
  });
  assert.deepEqual(
    ranked.map((r) => r.order.id),
    ['bundle', 'soon', 'later', 'late', 'big', 'heavy'],
  );
  assert.deepEqual(ranked[0].reasons, ['bundle', 'ready', 'light']);
  assert.deepEqual(ranked[1].reasons, ['ready', 'urgent', 'light']);
  assert.deepEqual(ranked[2].reasons, ['light']);
  // One box and 2 kg are held: a walker has room for one more box and 8 kg.
  assert.equal(ranked[4].blocked, 'boxes');
  assert.equal(ranked[5].blocked, 'weight');
  assert.deepEqual(
    ranked.map((r) => r.pick),
    [true, true, true, true, false, false],
  );
  assert.equal(ranked.length, offers.length);
  // A stop that is already picked up is no longer on the way.
  const collected = rankOffers({
    driver: walker,
    offers,
    orders: [held('M3', { status: 'picked_up', pickedCount: 1 })],
    now,
  });
  assert.ok(
    !collected.find((r) => r.order.id === 'bundle')!.reasons.includes('bundle'),
  );
});

void test('open jobs: pairs, part-time limits, waiting jobs and a short menu', () => {
  const pair = [job('a', 'M1'), job('b', 'M1'), job('c', 'M2')];
  const reasons = (jobsLeft: number | null, driver = walker) =>
    Object.fromEntries(
      rankOffers({ driver, offers: pair, orders: [], now, jobsLeft }).map(
        (r) => [r.order.id, r.reasons.includes('pair')],
      ),
    );
  assert.deepEqual(reasons(null), { a: true, b: true, c: false });
  assert.deepEqual(reasons(2), { a: true, b: true, c: false });
  // One job left today: a second job at the same stop cannot be taken.
  assert.deepEqual(reasons(1), { a: false, b: false, c: false });
  // Two boxes together exceed what is left after a held box.
  assert.deepEqual(
    Object.values(
      Object.fromEntries(
        rankOffers({
          driver: walker,
          offers: pair,
          orders: [held('M9')],
          now,
        }).map((r) => [r.order.id, r.reasons.includes('pair')]),
      ),
    ),
    [false, false, false],
  );
  // Equal jobs: the one that has waited twelve hours comes first.
  const waiting = rankOffers({
    driver: { id: 'D', capacity: 100, mode: 'car' },
    offers: [job('new', 'M1'), job('old', 'M2', { createdAt: at(-720) })],
    orders: [],
    now,
  });
  assert.equal(waiting[0].order.id, 'old');
  // Menu of five, everything else still listed.
  const many = rankOffers({
    driver: { id: 'D', capacity: 100, mode: '' },
    offers: Array.from({ length: 12 }, (_, i) => job('j' + i, 'M' + i)),
    orders: [],
    now,
  });
  assert.equal(many.length, 12);
  assert.equal(many.filter((r) => r.pick).length, 5);
  assert.ok(many.slice(0, 5).every((r) => r.pick));
  // The same input always gives the same order, and couriers are not all shown
  // the same first job among equals.
  const first = (id: string) =>
    rankOffers({
      driver: { id, capacity: 100, mode: '' },
      offers: Array.from({ length: 12 }, (_, i) => job('j' + i, 'M' + i)),
      orders: [],
      now,
    })[0].order.id;
  assert.equal(first('D'), first('D'));
  assert.ok(
    new Set(Array.from({ length: 20 }, (_, i) => first('driver-' + i))).size >
      3,
  );
});

void test('automatic assignment: same pickup, then free room, then fewer jobs', () => {
  const driver = (id: string, extra = {}) => ({
    id,
    capacity: 10,
    mode: '',
    boxes: 0,
    weight: 0,
    jobs: 0,
    samePickup: 0,
    ...extra,
  });
  const order = { boxes: 2, weight: 12 };
  assert.equal(chooseDriver(order, []), undefined);
  assert.equal(
    chooseDriver(order, [
      driver('idle'),
      driver('there', { boxes: 6, weight: 40, jobs: 3, samePickup: 1 }),
    ])!.id,
    'there',
  );
  // A courier already at the stop but without room is skipped.
  assert.equal(
    chooseDriver(order, [
      driver('full', { boxes: 9, jobs: 3, samePickup: 1 }),
      driver('idle', { boxes: 5, jobs: 1 }),
      driver('busy', { boxes: 7, jobs: 1 }),
    ])!.id,
    'idle',
  );
  // Share of capacity, not the number of orders, decides.
  assert.equal(
    chooseDriver(order, [
      driver('small', { capacity: 4, boxes: 1, jobs: 1 }),
      driver('large', { capacity: 100, boxes: 20, jobs: 5 }),
    ])!.id,
    'large',
  );
  assert.equal(
    chooseDriver(order, [
      driver('b', { jobs: 2 }),
      driver('a', { jobs: 2 }),
      driver('c', { jobs: 1 }),
    ])!.id,
    'c',
  );
  // 12 kg is too heavy for a walker or transit rider, fine for a bike.
  assert.equal(
    chooseDriver(order, [
      driver('walk', { mode: 'walk' }),
      driver('transit', { mode: 'transit' }),
    ]),
    undefined,
  );
  assert.equal(
    chooseDriver(order, [
      driver('walk', { mode: 'walk' }),
      driver('bike', { mode: 'bike' }),
    ])!.id,
    'bike',
  );
});

void test('nearby jobs: distance counts for people on foot, places stay coarse', () => {
  assert.ok(
    Math.abs(distanceKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 111.19) < 0.1,
  );
  assert.equal(distanceKm({ lat: 23, lon: 113 }, { lat: 23, lon: 113 }), 0);
  assert.equal(coarse(37.56789), 37.57);
  assert.equal(coarse(-122.4194), -122.42);
  assert.deepEqual(place(0, 0), { lat: 0, lon: 0 });
  for (const bad of [
    [91, 0],
    [0, 181],
    ['1', 2],
    [null, 2],
    [NaN, 2],
  ])
    assert.equal(place(bad[0], bad[1]), null);
  const here = { lat: 23, lon: 113.3 };
  const offers = [
    job('far', 'M1', { deadline: at(200), pickupLat: 23.2, pickupLon: 113.3 }),
    job('near', 'M2', { deadline: at(400), pickupLat: 23, pickupLon: 113.305 }),
    job('unknown', 'M3', { deadline: at(300) }),
  ];
  const order = (mode: string, from: typeof here | null, hub = from) =>
    rankOffers({
      driver: { id: 'D', capacity: 100, mode },
      offers,
      orders: [],
      now,
      from,
      hub,
    });
  // Without a position nothing changes: the earliest deadline leads.
  assert.deepEqual(
    order('walk', null).map((r) => [r.order.id, r.km]),
    [
      ['far', null],
      ['unknown', null],
      ['near', null],
    ],
  );
  // On foot, 22 km away is hours of walking; a job with no known place is not
  // pushed down for that.
  const walking = order('walk', here);
  assert.deepEqual(
    walking.map((r) => r.order.id),
    ['unknown', 'near', 'far'],
  );
  const near = walking.find((r) => r.order.id === 'near')!,
    far = walking.find((r) => r.order.id === 'far')!;
  assert.ok(near.reasons.includes('near') && !far.reasons.includes('near'));
  // About 0.5 km there and 0.5 km on to the hub, stretched for real streets.
  assert.ok(near.km! > 1.2 && near.km! < 1.5, String(near.km));
  assert.ok(far.km! > 55 && far.km! < 60, String(far.km));
  assert.equal(walking.find((r) => r.order.id === 'unknown')!.km, null);
  // By car the same distance is about two hours: the earlier deadline of the
  // far job still puts it ahead of the near one.
  assert.deepEqual(
    order('car', here).map((r) => r.order.id),
    ['unknown', 'far', 'near'],
  );
  // Without a hub position only the way to the pickup is counted.
  assert.ok(
    order('walk', here, null).find((r) => r.order.id === 'near')!.km! < 0.8,
  );
});
