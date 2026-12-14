import assert from 'node:assert/strict';
export async function testSharing({ request, db, base, join }) {
  const uuid = () => crypto.randomUUID();
  const share = (who, body, expected = 200) =>
    request(who, '/api/sharing', body ? 'POST' : 'GET', body, expected);
  const host = 'space-host',
    second = 'space-backup',
    a = 'casual-a',
    b = 'casual-b';
  await share(null, undefined, 401);
  const application = {
    action: 'apply',
    name: 'Park',
    area: 'East',
    phone: '01077771234',
    address: 'PRIVATE 7F Unit A',
    kind: 'home',
    opens: '09:00',
    closes: '20:00',
    timezone: 'Asia/Seoul',
    capacity: 2,
    consent: true,
  };
  await share(host, { ...application, capacity: 0 }, 400);
  await share(host, { ...application, consent: false }, 400);
  await share(host, { ...application, opens: '21:00' }, 400);
  await share(host, { ...application, name: application.phone }, 400);
  await share(host, application);
  await share(host, application, 409);
  await request(host, '/api/workspace', 'GET', undefined, 403);
  const first = (await share(host)).own;
  assert.equal(first.status, 'pending');
  assert.equal((await share(second)).own, null);
  assert.equal((await share(second)).requests.length, 0);
  const approval = {
    action: 'approve',
    id: first.id,
    revision: first.revision,
  };
  await share(host, approval, 403);
  await share('driver', approval, 403);
  await share('admin', { ...approval, action: 'reject', reason: 'check' });
  await share('admin', approval, 409);
  const rejected = (await share(host)).own;
  assert.equal(rejected.reviewNote, 'check');
  await share(host, { ...application, revision: rejected.revision });
  const place = (await share('admin')).requests.find((s) => s.id === first.id);
  await share('admin', { ...approval, revision: place.revision });
  await share('admin', { ...approval, revision: place.revision }, 409);
  await share(second, { ...application, kind: 'space', name: 'Hall' });
  const other = (await share(second)).own;
  await share('admin', {
    action: 'approve',
    id: other.id,
    revision: other.revision,
  });
  const hubId = first.id;
  const driver = async (name) => {
    const pid = (
      await request('admin', '/api/directory/partners', 'POST', {
        kind: 'driver',
        name,
        phone: '01044445555',
        hubId,
        vehicle: 'test',
        capacity: 12,
        available: true,
        active: true,
      })
    ).id;
    await join(name, pid);
    return pid;
  };
  const da = await driver(a),
    dbid = await driver(b);
  const stop = async (who) =>
    (await request(who, '/api/workspace?compact=1')).hubs.find(
      (h) => h.id === hubId,
    );
  assert.equal((await stop(a)).address, '');
  assert.equal((await stop('merchant')).phone, '');
  assert.equal((await stop('admin')).address, application.address);
  await request('admin', '/api/directory/hubs', 'POST', { id: hubId }, 409);
  await share(a, { action: 'limit', limit: 3 }, 400);
  await share('merchant', { action: 'limit', limit: 1 }, 403);
  await share(a, { action: 'limit', limit: 1, driverId: dbid }, 403);
  await share('admin', { action: 'limit', limit: 2, driverId: da });
  assert.equal((await request(a, '/api/workspace')).partners[0].dailyLimit, 2);
  await share(a, { action: 'limit', limit: 1 });
  await share(b, { action: 'limit', limit: 2 });
  const day = new Date(Date.now() + 172800000).toISOString().slice(0, 10);
  const eta = day + 'T05:00:00.000Z',
    deadline = day + 'T08:00:00.000Z';
  const create = (options = {}, expected = 200) =>
    request(
      'merchant',
      '/api/orders',
      'POST',
      {
        ...base,
        saveCustomer: false,
        hubId,
        deadline,
        boxes: 1,
        requestId: uuid(),
        ...options,
      },
      expected,
    );
  const action = (who, oid, data, expected) =>
    request(who, '/api/orders/' + oid, 'PATCH', data, expected);
  const cancel = (oid) =>
    action('admin', oid, { action: 'cancel', reason: 'test' });
  await create({ deadline: day + 'T12:00:00.000Z' }, 409);
  const toggle = async (accepting) =>
    share(host, {
      action: 'accepting',
      revision: (await share(host)).own.revision,
      accepting,
    });
  await toggle(false);
  await create({}, 409);
  await toggle(true);
  const seed = uuid();
  await create({ requestId: seed });
  await create({ requestId: seed });
  assert.equal((await share(host)).own.reserved, 1);
  const collision = await Promise.all(
    Array.from({ length: 100 }, () => create({}, [200, 409])),
  );
  const won = collision.filter((r) => r.id);
  assert.equal(won.length, 1);
  assert.equal(
    collision.filter((r) => r.error?.includes('남은 보관')).length,
    99,
  );
  const two = won[0].id;
  assert.equal((await share(host)).own.reserved, 2);
  assert.ok(
    !(await share(host)).incoming.some(
      (job) =>
        'customerName' in job || 'qrToken' in job || 'pickupPhone' in job,
    ),
  );
  await action('admin', seed, { action: 'autoAssign' }, 400);
  await action(
    'admin',
    seed,
    { action: 'reschedule', reason: 'test', deadline: day + 'T12:00:00.000Z' },
    409,
  );
  await action(
    a,
    seed,
    { action: 'claim', eta: new Date(Date.now() + 300000).toISOString() },
    400,
  );
  const claims = await Promise.all(
    [seed, two].map((oid) =>
      action(a, oid, { action: 'claim', eta }, [200, 409]),
    ),
  );
  assert.equal(claims.filter((r) => r.id).length, 1);
  const chosen = claims.find((r) => r.id).id,
    otherId = chosen === seed ? two : seed;
  assert.equal((await stop(a)).address, application.address);
  assert.equal((await stop(b)).address, '');
  await action('admin', otherId, { action: 'assign', driverId: da }, 409);
  await action('admin', chosen, { action: 'assign', driverId: dbid });
  assert.equal((await stop(a)).address, '');
  assert.equal((await stop(b)).address, application.address);
  await cancel(chosen);
  assert.equal((await stop(b)).address, '');
  assert.equal((await share(host)).own.reserved, 1);
  await cancel(otherId);
  const booked = (await create({ boxes: 2 })).id;
  await action(a, booked, { action: 'claim', eta });
  await toggle(false);
  const token = (await request(a, '/api/orders/' + booked)).order.qrToken;
  const scan = (i, who = host, status) =>
    share(who, { action: 'receive', code: 'DBM:' + token + ':' + i }, status);
  await scan(1, host, 400);
  await scan(1, second, 403);
  await scan(1, a, 403);
  const pick = (who, code) =>
    request(who, '/api/scan', 'POST', { stage: 'pickup', code });
  await pick(a, 'DBM:' + token + ':1');
  await scan(1);
  assert.equal((await scan(1)).duplicate, true);
  assert.equal((await share(host)).incoming[0].receivedCount, 1);
  await share(host, { action: 'release', orderId: booked }, 409);
  await share(
    'admin',
    { action: 'recover', reason: 'test', orderId: booked },
    409,
  );
  await pick(a, 'DBM:' + token + ':2');
  await scan(2);
  assert.equal((await stop(a)).address, '');
  await toggle(true);
  await create({}, 409);
  assert.equal((await share(host)).own.reserved, 2);
  await share(second, { action: 'release', orderId: booked }, 409);
  await share(host, { action: 'release', orderId: booked });
  await share(host, { action: 'release', orderId: booked }, 409);
  assert.equal((await share(host)).own.reserved, 0);
  const next = (await create()).id;
  await action(a, next, { action: 'claim', eta }, 409);
  assert.equal((await request(a, '/api/workspace')).partners[0].todayJobs, 1);
  assert.equal(
    (await request('admin', '/api/workspace')).partners.find((p) => p.id === da)
      .todayJobs,
    1,
  );
  await share(a, { action: 'limit', limit: 2 });
  await action(a, next, { action: 'claim', eta });
  const last = (await create()).id;
  await action(a, last, { action: 'claim', eta }, 409);
  const qr = (await request(a, '/api/orders/' + next)).order.qrToken;
  await pick(a, 'DBM:' + qr + ':1');
  await share(host, { action: 'receive', code: 'DBM:' + qr + ':1' });
  assert.ok((await share('admin')).held.some((r) => r.orderId === next));
  await share(host, { action: 'recover', orderId: next, reason: 'test' }, 403);
  await share('admin', {
    action: 'recover',
    orderId: next,
    reason: 'handover checked',
  });
  assert.equal(
    (
      await db
        .prepare(
          'SELECT COUNT(*) AS n FROM events WHERE orderId=? AND detail=?',
        )
        .bind(next, 'handover checked')
        .first()
    ).n,
    1,
  );
  await cancel(last);
  assert.equal((await share(host)).own.reserved, 0);
  console.log(
    'PASS: shared hub race (100 requests, one slot), host scope, QR custody, release and daily limits.',
  );
}
