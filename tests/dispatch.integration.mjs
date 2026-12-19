import assert from 'node:assert/strict';
// Carrying limits by the way a courier moves, clear refusals, and automatic
// assignment that bundles one pickup stop before spreading the load.
export async function testDispatch({ request, base, join }) {
  const uuid = () => crypto.randomUUID();
  const hubId = (
    await request('admin', '/api/directory/hubs', 'POST', {
      name: '배차 시험 센터',
      company: '시험 특송',
      address: '배차 시험 주소',
      phone: '01000000000',
      cutoff: '22:00',
      timezone: 'Asia/Seoul',
    })
  ).id;
  const profile = (name, capacity, extra = {}) => ({
    kind: 'driver',
    name,
    phone: '01044446666',
    hubId,
    vehicle: 'test',
    capacity,
    available: true,
    active: true,
    ...extra,
  });
  const driver = async (name, capacity) => {
    const id = (
      await request(
        'admin',
        '/api/directory/partners',
        'POST',
        profile(name, capacity),
      )
    ).id;
    await join(name, id);
    return id;
  };
  const walker = await driver('dispatch-walker', 12),
    rider = await driver('dispatch-rider', 12),
    van = await driver('dispatch-van', 6),
    truck = await driver('dispatch-truck', 20);
  const mode = (who, body, expected = 200) =>
    request(who, '/api/sharing', 'POST', { action: 'mode', ...body }, expected);
  await mode('dispatch-walker', { mode: 'rocket' }, 400);
  await mode('dispatch-walker', {}, 400);
  await mode('merchant', { mode: 'walk' }, 403);
  await mode('dispatch-walker', { mode: 'walk', driverId: van }, 403);
  await mode('dispatch-walker', { mode: 'walk' });
  await mode('admin', { mode: 'bike', driverId: rider });
  await mode('admin', { mode: 'car', driverId: uuid() }, 409);
  const own = async (who) => (await request(who, '/api/workspace')).partners[0];
  assert.equal((await own('dispatch-walker')).mode, 'walk');
  assert.equal((await own('dispatch-van')).mode, '');
  // Editing a courier in the directory keeps the mode the courier chose.
  await request('admin', '/api/directory/partners', 'POST', {
    ...profile('dispatch-rider', 12),
    id: rider,
  });
  assert.equal((await own('dispatch-rider')).mode, 'bike');

  const soon = (minutes) =>
    new Date(Date.now() + minutes * 60000).toISOString();
  const eta = soon(60);
  const create = async (options = {}) =>
    (
      await request('merchant', '/api/orders', 'POST', {
        ...base,
        saveCustomer: false,
        hubId,
        deadline: soon(180),
        pickupAt: soon(-1),
        boxes: 1,
        weight: 1,
        requestId: uuid(),
        ...options,
      })
    ).id;
  const act = (who, id, data, expected) =>
    request(who, '/api/orders/' + id, 'PATCH', data, expected);
  const claim = (who, id, expected) =>
    act(who, id, { action: 'claim', eta }, expected);
  const holder = async (id) =>
    (await request('admin', '/api/orders/' + id)).order.driverId;

  // On foot: two boxes and 10 kg in one trip, counted with what is already held.
  const heavy = await create({ weight: 10.5 }),
    wide = await create({ boxes: 3, weight: 3 });
  assert.match(
    (await claim('dispatch-walker', heavy, 409)).error,
    /무겁습니다/,
  );
  assert.match((await claim('dispatch-walker', wide, 409)).error, /적재량/);
  await claim('dispatch-walker', await create({ weight: 6 }));
  assert.match(
    (await claim('dispatch-walker', await create({ weight: 4.1 }), 409)).error,
    /무겁습니다/,
  );
  await claim('dispatch-walker', await create({ weight: 4 }));
  assert.match(
    (await claim('dispatch-walker', await create({ weight: 0.1 }), 409)).error,
    /적재량/,
  );
  // Two claims at once cannot both use the last free room.
  const pair = [
    await create({ boxes: 3, weight: 12 }),
    await create({ boxes: 2, weight: 12 }),
  ];
  const raced = await Promise.all(
    pair.map((id) => claim('dispatch-rider', id, [200, 409])),
  );
  assert.equal(raced.filter((r) => r.id).length, 1);
  for (const id of pair)
    if ((await holder(id)) === rider)
      await act('admin', id, { action: 'cancel', reason: 'test' });

  // A manager who assigns by hand decides the load, within the registered capacity.
  await act('admin', heavy, { action: 'assign', driverId: walker });
  assert.equal(await holder(heavy), walker);
  const stop = { pickupAddress: '배차 시험 픽업 1' };
  const first = await create({ ...stop, boxes: 2 });
  await act('admin', first, { action: 'assign', driverId: van });

  // Automatic assignment: the courier who already goes to that pickup point.
  const second = await create({ ...stop, boxes: 2 });
  await act('admin', second, { action: 'autoAssign' });
  assert.equal(await holder(second), van);
  // Another pickup address of the same merchant is no bundle: most free room.
  const elsewhere = await create({
    pickupAddress: '배차 시험 픽업 2',
    boxes: 2,
  });
  await act('admin', elsewhere, { action: 'autoAssign' });
  assert.equal(await holder(elsewhere), truck);
  // The courier at the stop is full: the bundle rule never overloads.
  const third = await create({ ...stop, boxes: 3 });
  assert.match(
    (await act('admin', third, { action: 'assign', driverId: van }, 409)).error,
    /적재량/,
  );
  await act('admin', third, { action: 'autoAssign' });
  assert.equal(await holder(third), truck);
  // Walkers and riders are skipped for loads they cannot carry.
  for (const id of [van, truck])
    await request('admin', '/api/directory/partners', 'POST', {
      ...profile(
        id === van ? 'dispatch-van' : 'dispatch-truck',
        id === van ? 6 : 20,
        {
          available: false,
        },
      ),
      id,
    });
  const medium = await create({ weight: 15 });
  await act('admin', medium, { action: 'autoAssign' });
  assert.equal(await holder(medium), rider);
  assert.match(
    (
      await act(
        'admin',
        await create({ weight: 6 }),
        { action: 'autoAssign' },
        400,
      )
    ).error,
    /기사가 없습니다/,
  );
  console.log(
    'PASS: carrying limits on foot, by transit and bike, clear refusals, one-stop bundles and load-balanced automatic assignment.',
  );
}
