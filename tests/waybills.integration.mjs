import assert from 'node:assert/strict';
export async function testWaybills({
  request,
  mf,
  users,
  db,
  base,
  driver,
  hub,
}) {
  let checks = 0;
  const eq = (a, b) => {
      assert.deepEqual(a, b);
      checks++;
    },
    uuid = () => crypto.randomUUID();
  const oid = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
    })
  ).id;
  const path = `/api/orders/${oid}/waybill`;
  await request(null, path, 'GET', undefined, 401);
  await request('other', path, 'GET', undefined, 403);
  await request('driver', path, 'GET', undefined, 403);
  await request('admin', `/api/orders/${oid}`, 'PATCH', {
    action: 'assign',
    driverId: driver,
  });
  let data = await request('driver', path);
  eq(data.revision, '');
  eq(data.canEdit, true);
  eq(data.fields.quantity, 0);
  const fields = {
    ...data.fields,
    senderName: '华东工厂',
    recipientName: '베트남 납품처',
    recipientPhone: '+84 912 345 678',
    goods: 'B2B 부품 · Linh kiện',
    quantity: 25,
    unit: 'PCS',
  };
  const payload = (detail, extra = {}) => ({
    ...fields,
    revision: detail.revision,
    lastMutation: detail.lastMutation,
    requestId: uuid(),
    ...extra,
  });
  for (const bad of [
    { quantity: 0 },
    { quantity: 1.1 },
    { quantity: true },
    { unit: 'UNKNOWN' },
    { recipientPhone: '1234' },
    { recipientName: '' },
    { goods: 'x'.repeat(121) },
  ])
    await request('driver', path, 'POST', payload(data, bad), 400);
  await request('other', path, 'POST', payload(data), 403);
  await request('driver', path, 'POST', payload(data), 403, {
    origin: 'https://other.test',
  });
  const firstBody = payload(data),
    first = await request('driver', path, 'POST', firstBody);
  eq((await request('driver', path, 'POST', firstBody)).id, first.id);
  data = await request('merchant', path);
  eq(data.history.length, 1);
  eq(data.fields, fields);
  const order = (await request('merchant', `/api/orders/${oid}`)).order;
  eq(order.customerName, fields.recipientName);
  eq(order.customerPhone, fields.recipientPhone);
  eq(order.items, fields.goods);
  eq(
    [order.boxes, order.weight, order.fee],
    [base.boxes, base.weight, base.fee],
  );
  await request('driver', path, 'POST', payload(data, { quantity: 26 }), 400);
  await request(
    'driver',
    path,
    'POST',
    payload(data, { revision: 'stale', reason: '정정' }),
    409,
  );
  const same = payload(data, { reason: '동시 재전송' });
  const retries = await Promise.all([
    request('driver', path, 'POST', same),
    request('driver', path, 'POST', same),
  ]);
  eq(
    retries.map((r) => r.id),
    [same.requestId, same.requestId],
  );
  eq((await request('driver', path)).history.length, 2);
  eq(
    (
      await db
        .prepare(
          "SELECT COUNT(*) n FROM events WHERE orderId=? AND action='스티커 B/L 발행'",
        )
        .bind(oid)
        .first()
    ).n,
    2,
  );
  data = await request('driver', path);
  const candidates = [
    payload(data, { reason: '동시 수정 A', quantity: 27 }),
    payload(data, { reason: '동시 수정 B', quantity: 28 }),
  ];
  const race = await Promise.all(
    candidates.map((body) =>
      mf.dispatchFetch('https://test.local' + path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': users.driver,
          'oai-authenticated-user-email': users.driver + '@example.test',
        },
        body: JSON.stringify(body),
      }),
    ),
  );
  eq(
    race.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  for (const response of race) await response.text();
  data = await request('driver', path);
  eq(data.history.length, 3);
  const winner = candidates[race.findIndex((r) => r.status === 200)];
  eq(data.fields.quantity, winner.quantity);
  // Replaying an older successful request must not roll the active revision back.
  await request('driver', path, 'POST', same);
  eq((await request('driver', path)).revision, winner.requestId);

  const token = order.qrToken,
    guest = '/api/guest-tracking',
    valid = { token, last4: '5678' };
  await request(null, guest, 'POST', { ...valid, extra: 'x'.repeat(600) }, 413);
  await request(null, guest, 'POST', { token, last4: '678' }, 400);
  await request(null, guest, 'POST', { token, last4: 5678 }, 400);
  await request(null, guest, 'POST', { token, last4: '0000' }, 403);
  const result = await request(null, guest, 'POST', valid);
  eq(result.reference, order.reference);
  eq(result.recipient, '베**');
  eq(result.signed, false);
  eq(
    Object.keys(result).sort(),
    [
      'reference',
      'recipient',
      'status',
      'boxes',
      'pickedCount',
      'receivedCount',
      'deliveredCount', 'confirmedCount', 'remainingCount',
      'flight',
      'route',
      'master',
      'signed',
      'timeline',
      'warnings',
      'checkedAt',
    ].sort(),
  );
  const serialized = JSON.stringify(result);
  for (const secret of [
    fields.recipientPhone,
    fields.recipientAddress,
    fields.senderAddress,
    base.notes,
    order.id,
    order.qrToken,
    'signatureKey',
    'fee',
  ])
    eq(serialized.includes(secret), false);
  await request(null, guest, 'POST', { token: uuid(), last4: '5678' }, 403);
  const unsafeGet = await mf.dispatchFetch(
    'https://test.local' + guest + '?token=' + token + '&last4=5678',
  );
  eq(unsafeGet.status, 405);
  await unsafeGet.text();
  await request(null, guest, 'POST', valid, 403, {
    origin: 'https://other.test',
  });
  // Failed attempts persist across IP changes; correct lookups do not reset failures.
  await db.prepare('DELETE FROM tracking_limits').run();
  for (let n = 0; n < 4; n++)
    await request(null, guest, 'POST', { token, last4: '0000' }, 403, {
      'cf-connecting-ip': `192.0.2.${n + 1}`,
    });
  await request(null, guest, 'POST', valid);
  await request(null, guest, 'POST', { token, last4: '0000' }, 403);
  await request(null, guest, 'POST', valid, 429);
  await db.prepare('UPDATE tracking_limits SET expiresAt=0').run();
  await request(null, guest, 'POST', valid);
  // A simultaneous attack cannot get more than five verification attempts per code.
  await db.prepare('DELETE FROM tracking_limits').run();
  const guesses = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      mf.dispatchFetch('https://test.local' + guest, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': `198.51.100.${i + 1}`,
        },
        body: JSON.stringify({ token, last4: '0000' }),
      }).then(async response=>({status:response.status,body:await response.text()})),
    ),
  );
  eq(guesses.filter((r) => r.status === 403).length, 5);
  eq(guesses.filter((r) => r.status === 429).length, 3);
  for (const response of guesses) assert.equal(typeof JSON.parse(response.body).error,'string');
  await db.prepare('DELETE FROM tracking_limits').run();
  for (let n = 0; n < 30; n++) await request(null, guest, 'POST', valid);
  await request(null, guest, 'POST', valid, 429);
  await db.prepare('DELETE FROM tracking_limits').run();

  const code = (parcel) =>
    `https://test.local/track?code=${token}&scan=${encodeURIComponent(`DBM:${token}:${parcel}`)}`;
  await request('driver', '/api/scan', 'POST', {
    stage: 'pickup',
    code: code(1),
  });
  eq((await request('driver', path)).canEdit, true);
  let track = await request(null, guest, 'POST', valid);
  eq(track.pickedCount, 1);
  await request(
    'driver',
    '/api/scan',
    'POST',
    { stage: 'pickup', code: `https://test.local/track?code=${token}` },
    400,
  );
  await request('driver', '/api/scan', 'POST', {
    stage: 'pickup',
    code: code(2),
  });
  await request('admin', '/api/scan', 'POST', {
    stage: 'receive',
    code: code(1),
    hubId: hub,
  });
  data = await request('driver', path);
  eq(data.canEdit, false);
  await request(
    'driver',
    path,
    'POST',
    payload(data, { reason: '입고 후 변경' }),
    409,
  );
  await request('admin', '/api/scan', 'POST', {
    stage: 'receive',
    code: code(2),
    hubId: hub,
  });
  track = await request(null, guest, 'POST', valid);
  eq(track.receivedCount, 2);
  eq(
    track.timeline.some((e) => e.label === '입고 마감 완료'),
    true,
  );
  await request('admin', `/api/tracking/${oid}/delivery`, 'POST', {
    driverId: driver,
    revision: '',
  });
  for (const parcel of [1, 2])
    await request('driver', '/api/scan', 'POST', {
      stage: 'destination',
      code: code(parcel),
    });
  const delivery = (await request('driver', `/api/tracking/${oid}`)).delivery;
  await request('driver', `/api/tracking/${oid}/complete`, 'POST', {
    requestId: uuid(),
    revision: delivery.revision,
    recipientName: '수령인',
    recipientConfirmed: true,
    strokes: [
      [
        [10, 20],
        [30, 40],
        [60, 20],
        [90, 50],
        [120, 30],
        [160, 60],
        [190, 20],
        [220, 60],
      ],
    ],
    width: 600,
    height: 240,
  });
  track = await request(null, guest, 'POST', valid);
  eq(track.signed, true);
  eq(track.status, '수취 확인 · 배송 완료');
  eq(track.deliveredCount, 2);
  await request(null, `/api/tracking/${oid}/signature`, 'GET', undefined, 401);
  // Existing completed orders remain printable without inventing a goods quantity.
  await db.prepare('DELETE FROM waybills WHERE orderId=?').bind(oid).run();
  data = await request('driver', path);
  eq(data.legacy, true);
  eq([data.fields.quantity, data.fields.unit], [2, 'BOX']);
  const cancelled = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
    })
  ).id;
  await request('merchant', `/api/orders/${cancelled}`, 'PATCH', {
    action: 'cancel',
    reason: '취소 시험',
  });
  data = await request('merchant', `/api/orders/${cancelled}/waybill`);
  eq(data.legacy, false);
  eq(data.canEdit, false);
  const cancelledToken = (await request('merchant', `/api/orders/${cancelled}`))
    .order.qrToken;
  eq(
    (
      await request(null, guest, 'POST', {
        token: cancelledToken,
        last4: '2222',
      })
    ).status,
    '발송 취소',
  );
  // Flight/master details are projected without private operation notes or signature blobs.
  const masterOrder = await db
    .prepare(
      'SELECT o.qrToken,o.customerPhone,m.masterNumber FROM orders o JOIN order_flights b ON b.orderId=o.id JOIN flight_masters m ON m.flightId=b.flightId WHERE m.masterNumber=? LIMIT 1',
    )
    .bind('180-99990000')
    .first();
  track = await request(null, guest, 'POST', {
    token: masterOrder.qrToken,
    last4: masterOrder.customerPhone.replace(/\D/g, '').slice(-4),
  });
  eq(track.master, masterOrder.masterNumber);
  eq(
    track.timeline.some((e) => e.label === '항편 출발'),
    true,
  );
  return checks;
}
