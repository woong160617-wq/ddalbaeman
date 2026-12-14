import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
export async function testTrade({ mf, users, request, db, base, hub, join }) {
  const uuid = () => crypto.randomUUID(),
    gps = '/api/trip-location',
    bundle = '/api/customs/bundle',
    tax = '/api/settlements/tax';
  async function file(who, url, body) {
    const u = users[who] || who;
    const r = await mf.dispatchFetch('https://test.local' + url, {
      headers: {
        'oai-authenticated-user-id': u,
        'oai-authenticated-user-email': u + '@example.test',
        'content-type': 'application/json',
      },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status !== 200)
      throw Error(url + ' ' + r.status + ' ' + (await r.text()));
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
    return XLSX.read(new Uint8Array(await r.arrayBuffer()), { type: 'array' });
  }
  const driver = (
    await request('admin', '/api/directory/partners', 'POST', {
      kind: 'driver',
      name: 'Trip test',
      phone: '01099991111',
      address: 'Test',
      hubId: hub,
      vehicle: 'Test',
      capacity: 50,
      active: true,
      available: true,
    })
  ).id;
  await join('trip-driver', driver);
  const create = async () =>
    (
      await request('merchant', '/api/orders', 'POST', {
        ...base,
        boxes: 2,
        weight: 3.4,
        requestId: uuid(),
        saveCustomer: false,
      })
    ).id;
  const make = async (oid, lane = 'CN-KR') => {
    const wb = await file(
      'merchant',
      '/api/orders/' + oid + '/packing/template?lane=' + lane,
    );
    const meta = wb.Sheets['기본정보'];
    assert.ok(!JSON.stringify(meta).includes(base.customerPhone));
    assert.ok(!JSON.stringify(meta).includes(base.customerAddress));
    if (lane !== 'local') {
      meta.B7 = { t: 's', v: 'USD' };
      meta.B8 = { t: 's', v: 'INV1' };
      meta.B9 = { t: 's', v: '2026-01-15' };
    }
    for (const [name, rows] of [
      [
        '박스',
        [
          [1, 1.2, 1, 20, 10, 10],
          [2, 2.2, 2, 30, 20, 10],
        ],
      ],
      [
        '품목',
        [1, 2].map((n) => [
          n,
          '01',
          'T-shirt',
          2,
          'PCS',
          'CN',
          '',
          'cotton',
          '',
          '',
          ...(lane === 'local' ? [] : ['1.25']),
        ]),
      ],
    ]) {
      assert.ok(Array.isArray(rows));
      const header = XLSX.utils.sheet_to_json(wb.Sheets[name], {
        header: 1,
      })[0];
      wb.Sheets[name] = XLSX.utils.aoa_to_sheet([header, ...rows]);
    }
    return wb;
  };
  async function upload(oid, wb, rev = '', expected = 200) {
    const form = new FormData();
    form.append(
      'file',
      new File(
        [
          XLSX.write(wb, {
            type: 'array',
            bookType: 'xlsx',
            compression: true,
          }),
        ],
        'test.xlsx',
      ),
    );
    for (const [k, v] of Object.entries({
      requestId: uuid(),
      mode: 'save',
      revision: rev,
      reason: rev ? 'test revision' : '',
    }))
      form.append(k, v);
    return request(
      'merchant',
      '/api/orders/' + oid + '/packing',
      'POST',
      form,
      expected,
    );
  }
  const picks = [];
  for (const lane of ['CN-KR', 'CN-US', 'local']) {
    const oid = await create(),
      url = '/api/orders/' + oid,
      review = () => request('merchant', url + '/customs');
    const wb = await make(oid, lane);
    const start = { action: 'start', orderId: oid, consent: true };
    await request('admin', url, 'PATCH', {
      action: 'assign',
      driverId: driver,
    });
    const token = (await request('trip-driver', url)).order.qrToken;
    const scan = (n, receive = false) =>
      request(receive ? 'admin' : 'trip-driver', '/api/scan', 'POST', {
        code: 'DBM:' + token + ':' + n,
        stage: receive ? 'receive' : 'pickup',
        hubId: hub,
      });
    await request('trip-driver', gps, 'POST', start, 409);
    if (lane !== 'CN-US') await upload(oid, wb);
    assert.equal((await review()).intake, null);
    await scan(1);
    assert.equal((await scan(1)).duplicate, true);
    assert.equal((await review()).intake, null);
    await request('driver2', gps, 'POST', start, 409);
    await request('merchant', gps, 'GET', undefined, 403);
    await request(
      'trip-driver',
      gps,
      'POST',
      { ...start, consent: false },
      403,
    );
    const { session } = await request('trip-driver', gps, 'POST', start);
    const fix = {
      session,
      action: 'fix',
      orderId: oid,
      lat: 37.111499,
      lon: 126.441233,
      accuracy: 12,
      measured: Date.now(),
    };
    await request('trip-driver', gps, 'POST', fix);
    await request('trip-driver', gps, 'POST', fix, 409);
    const pos = (await request('admin', gps)).rows.find((r) => r.id === oid);
    assert.equal(pos.lat, 37.111);
    assert.equal(pos.accuracy, 100);
    assert.equal(pos.session, undefined);
    await request('trip-driver', gps, 'POST', {
      action: 'stop',
      orderId: oid,
      session,
    });
    await request(
      'trip-driver',
      gps,
      'POST',
      { ...fix, measured: Date.now() },
      409,
    );
    await request('trip-driver', gps, 'POST', start);
    await scan(2);
    if (lane === 'CN-US') {
      assert.equal((await review()).intake, null);
      await upload(oid, wb);
    }
    const data = await review();
    if (lane === 'local') assert.equal(data.intake, null);
    else {
      assert.equal(data.intake.lane, lane);
      assert.equal(data.defaults.values[0].unitValue, '1.25');
      const pick = { id: oid, stamp: data.intake.stamp };
      await request('other', bundle, 'POST', { picks: [pick] }, 409);
      await request('driver', bundle, 'POST', { picks: [pick] }, 403);
      await request('merchant', bundle, 'POST', { picks: [pick, pick] }, 400);
      const list = await request('merchant', '/api/customs?ready=1');
      assert.equal(list.rows.find((r) => r.id === oid).stamp, pick.stamp);
      const x = await file('merchant', bundle, { picks: [pick] });
      assert.equal(x.Sheets.Summary.I2.v, 5);
      assert.equal(x.Sheets['CN Export'].Q2.v, '61091000 / 610910');
      const input = data.defaults;
      input.values[0].exportCode = '61091000';
      input.values[0].importCode = '610910';
      await request('merchant', url + '/customs', 'PUT', {
        requestId: uuid(),
        packingId: data.packingId,
        revision: '',
        input,
      });
      await request('merchant', bundle, 'POST', { picks: [pick] }, 409);
      const saved = await review();
      assert.equal(saved.draft.input.values[0].exportCode, '61091000');
      picks.push({ id: oid, stamp: saved.intake.stamp });
    }
    await scan(1, true);
    await scan(2, true);
    assert.equal(
      await db
        .prepare('SELECT orderId FROM trip_locations WHERE orderId=?')
        .bind(oid)
        .first(),
      null,
    );
  }
  await request('admin', bundle, 'POST', { picks }, 409);
  for (const p of picks)
    p.stamp = (
      await request('admin', '/api/orders/' + p.id + '/customs')
    ).intake.stamp;
  const x = await file('admin', bundle, { picks });
  assert.ok(x.Sheets['KR Import'] && x.Sheets['US Import']);
  assert.equal(x.Sheets['CN Export'].P2.v, '61091000');
  await upload(
    picks[0].id,
    await make(picks[0].id),
    picks[0].stamp.split(':')[0],
  );
  await request('admin', bundle, 'POST', { picks }, 409);
  const state = await request(
    'merchant',
    '/api/orders/' + picks[0].id + '/customs',
  );
  assert.equal(state.intake.stale, 1);
  const args = {
    regime: 'US-NY',
    period: '2024-01',
    currency: 'USD',
    mode: 'return',
    tax: '100.50',
    credit: '7.40',
    prepaid: '3.10',
  };
  await request('merchant', tax, 'POST', args, 403);
  const taxBook = await file('admin', tax, args);
  assert.equal(taxBook.Sheets.Review.B2.v, '2023-12-01');
  assert.equal(taxBook.Sheets.Review.B10.v, 90);
  const rec = await db
    .prepare(
      "SELECT partnerId,period,currency FROM invoices WHERE status='issued' AND direction='receivable' LIMIT 1",
    )
    .first();
  assert.ok(rec);
  if (rec) {
    const month = await file('admin', tax, {
      ...args,
      ...rec,
      regime: 'KR-CORP',
      mode: 'invoice',
      tax: '',
      credit: '',
      prepaid: '',
    });
    assert.ok(month.Sheets.Monthly.F2.v > 0);
    assert.ok(!month.Sheets.Review.B7?.v);
  }
  console.log(
    'PASS: vendor templates, pickup in either order, HS, review bundle, revisions, opt-in GPS and tax review.',
  );
}
