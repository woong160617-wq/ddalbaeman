import assert from 'node:assert/strict';

export async function testRobots({ request, db, base }) {
  const uuid = () => crypto.randomUUID();
  const api = (body, expected = 200, who = 'admin') =>
    request(who, '/api/robots', 'POST', body, expected);
  const sync = () => api({ action: 'sync' });
  const fetchRun = async (id) => (await sync()).runs.find((r) => r.id === id);
  const create = (scenario = 'normal', orderId = null) => ({
    action: 'create',
    requestId: uuid(),
    orderId,
    scenario,
  });
  const payload = (r, action, extra = {}) => ({
    action,
    requestId: uuid(),
    revision: r.revision,
    runId: r.id,
    ...extra,
  });
  const change = async (r, cmd, extra) => {
    await api(payload(r, cmd, extra));
    return fetchRun(r.id);
  };
  const load = async (r) => {
    while (r.phase === 'loading')
      r = await change(r, 'load', { parcel: r.loaded + 1 });
    return r;
  };
  const elapsed = async (r, ms) => {
    await db
      .prepare('UPDATE robot_runs SET started=? WHERE id=?')
      .bind(Date.now() - ms, r.id)
      .run();
    return fetchRun(r.id);
  };
  await request(null, '/api/robots', 'GET', undefined, 401);
  for (const who of [
    'merchant',
    'driver',
    'staff12-accounting',
    'staff12-warehouse',
    'staff12-reception',
  ]) {
    await request(who, '/api/robots', 'GET', undefined, 403);
    await api(create(), 403, who);
  }
  await api({ action: 'sync' }, 200, 'staff12-dispatch');
  await api(create('live'), 400);
  await api(create('normal', uuid()), 409);
  const order = async (boxes = 2, weight = 3) =>
    (
      await request('merchant', '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        boxes,
        weight,
        saveCustomer: false,
      })
    ).id;
  const oid = await order();
  const original = () =>
    db.prepare('SELECT * FROM orders WHERE id=?').bind(oid).first();
  const before = await original();
  const large = await order(1, 100);
  await api(create('normal', large), 409);
  const attempts = await Promise.all(
    Array.from({ length: 12 }, () => api(create('normal', oid), [200, 409])),
  );
  assert.equal(attempts.filter((r) => r.id).length, 1);
  let run = await fetchRun(attempts.find((r) => r.id).id);
  assert.equal(run.robot, 'SIM-01');
  assert.equal(run.pin, '');
  const snapshot = JSON.stringify(await sync());
  for (const hidden of [
    before.customerName,
    before.pickupAddress,
    before.customerPhone,
    before.qrToken,
    before.lastMutation,
  ])
    assert.ok(!snapshot.includes(hidden));
  const first = payload(run, 'load', { parcel: 1 });
  await api(first);
  await api(first);
  await api(first, 403, 'driver');
  await api({ ...first, requestId: uuid() }, 409);
  run = await fetchRun(run.id);
  assert.equal(run.loaded, 1);
  await api(payload(run, 'load', { parcel: 1 }), 409);
  await api(payload(run, 'verify', { pin: '111111' }), 409);
  run = await load(run);
  assert.equal(run.phase, 'moving');
  assert.equal(run.pin, '');
  run = await elapsed(run, 16000);
  assert.equal(run.phase, 'arrived');
  assert.match(run.pin, /^\d{6}$/);
  const handover = payload(run, 'verify', { pin: run.pin });
  await api(handover);
  await api(handover);
  await api({ ...handover, requestId: uuid() }, 409);
  run = await fetchRun(run.id);
  assert.equal(run.phase, 'verified');
  assert.equal(run.pin, '');
  assert.deepEqual(await original(), before);
  for (const table of ['scans', 'invoice_lines', 'space_reservations']) {
    const row = await db
      .prepare('SELECT count(*) n FROM ' + table + ' WHERE orderId=?')
      .bind(oid)
      .first();
    assert.equal(row.n, 0);
  }
  assert.equal(
    (
      await db
        .prepare(
          "SELECT count(*) n FROM robot_events WHERE runId=? AND action='verify'",
        )
        .bind(run.id)
        .first()
    ).n,
    1,
  );

  const demo = create('delay');
  await api(demo);
  await api(demo);
  let lag = await load(await fetchRun(demo.requestId));
  lag = await elapsed(lag, 6000);
  assert.equal(lag.phase, 'waiting');
  lag = await elapsed(lag, 13000);
  assert.equal(lag.phase, 'moving');
  lag = await elapsed(lag, 21000);
  assert.equal(lag.phase, 'arrived');
  const wrong = lag.pin === '123456' ? '333333' : '123456';
  for (let n = 1; n <= 3; n++)
    lag = await change(lag, 'verify', { pin: wrong });
  assert.equal(lag.reason, 'mismatch');
  assert.equal(lag.phase, 'stopped');
  assert.equal(lag.pin, '');
  lag = await change(lag, 'retry');
  assert.equal(lag.phase, 'arrived');
  lag = await elapsed(lag, 110000);
  assert.equal(lag.reason, 'timeout');
  assert.equal(lag.pin, '');
  lag = await change(lag, 'human');
  assert.equal(lag.phase, 'human');

  for (const scenario of ['offline', 'blocked']) {
    let r = await load(await fetchRun((await api(create(scenario, oid))).id));
    r = await elapsed(r, 14000);
    assert.equal(r.phase, 'stopped');
    assert.equal(r.reason, scenario);
    const frozen = r.progress;
    r = await elapsed(r, 180000);
    assert.equal(r.progress, frozen);
    const originalUnit = r.robot;
    r = await change(r, 'replace');
    assert.notEqual(r.robot, originalUnit);
    assert.equal(r.loaded, 0);
    r = await load(r);
    r = await change(r, 'stop');
    assert.equal(r.reason, 'operator');
    const raced = await Promise.all(
      ['human', 'replace', 'retry', 'cancel'].map((op) =>
        api(payload(r, op), [200, 409]),
      ),
    );
    assert.equal(raced.filter((result) => result.id).length, 1);
    let after = await fetchRun(r.id);
    if (!['human', 'cancelled'].includes(after.phase))
      after = await change(after, 'human');
    await api(payload(r, 'retry'), 409);
    assert.equal((await fetchRun(r.id)).phase, after.phase);
    assert.deepEqual(await original(), before);
  }
  const linked = await load(
    await fetchRun((await api(create('normal', oid))).id),
  );
  await request('merchant', '/api/orders/' + oid, 'PATCH', {
    action: 'cancel',
    reason: 'simulation test',
  });
  const stale = await fetchRun(linked.id);
  assert.equal(stale.phase, 'changed');
  assert.equal(stale.pin, '');
  await api(payload(linked, 'human'), 409);
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await api(create())).id);
  const busy = (await sync()).runs.filter((r) => ids.includes(r.id));
  assert.equal(new Set(busy.map((r) => r.robot)).size, 3);
  await api(create(), 409);
  for (const r of busy) await change(r, 'cancel');
  console.log(
    'PASS: robot simulation — exclusive dispatch, four scenarios, takeover races, no live fulfillment, billing or order writes.',
  );
}
