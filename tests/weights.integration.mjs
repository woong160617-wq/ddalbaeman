import assert from 'node:assert/strict';
export async function testWeights({ request, db, base, hub, driver }) {
  let checks = 0;
  const eq = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  };
  const uuid = () => crypto.randomUUID();
  const utc = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const flightId = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'WGT901',
      airline: '중량 시험 특송',
      origin: 'CAN',
      destination: 'ICN',
      departureAt: utc(8),
      arrivalAt: utc(10),
      cutoffAt: utc(6),
      timezone: 'Asia/Shanghai',
      hubId: hub,
      status: 'open',
      note: '',
    })
  ).id;
  const actual = {
    basis: 'actual',
    divisor: 5000,
    aggregation: 'shipment',
    roundingKg: 0.01,
  };
  const weightRules = {
    version: 1,
    name: '시험 계약',
    validFrom: utc(-1),
    validUntil: utc(3),
    merchant: {
      ...actual,
      basis: 'greater',
      aggregation: 'piece',
      roundingKg: 0.5,
    },
    driver: actual,
  };
  const rows = [
    { count: 1, weightKg: 1, lengthCm: 30, widthCm: 30, heightCm: 30 },
    { count: 1, weightKg: 10, lengthCm: 10, widthCm: 10, heightCm: 10 },
  ];
  const flight = async (who = 'admin') =>
    (await request(who, '/api/flights?q=WGT901')).flights[0];
  const ratePayload = (f, currency = 'KRW', patch = {}) => ({
    currency,
    merchantUnit: 'kg',
    merchantRate: 100,
    driverUnit: 'kg',
    driverRate: 10,
    flightRevision: f.revision,
    revision: f.rates.find((r) => r.currency === currency)?.revision || '',
    weightRules,
    ...patch,
  });
  const save = async (currency = 'KRW', patch = {}) =>
    request(
      'admin',
      `/api/flights/${flightId}/rates`,
      'POST',
      ratePayload(await flight(), currency, patch),
    );
  const payload = (f, currency = 'KRW', patch = {}) => ({
    ...base,
    requestId: uuid(),
    flightId,
    flightRevision: f.revision,
    rateRevision: f.rates.find((r) => r.currency === currency).revision,
    currency,
    weight: 11,
    boxes: 2,
    measurements: rows,
    fee: 1,
    weightSnapshot: { merchant: { chargeableKg: 0.01 } },
    ...patch,
  });

  const empty = await flight();
  await request(
    'merchant',
    `/api/flights/${flightId}/rates`,
    'POST',
    ratePayload(empty),
    403,
  );
  for (const rules of [
    null,
    { ...weightRules, version: 2 },
    { ...weightRules, merchant: { ...actual, divisor: 0 } },
    { ...weightRules, validFrom: utc(2), validUntil: utc(1) },
  ]) {
    await request(
      'admin',
      `/api/flights/${flightId}/rates`,
      'POST',
      ratePayload(empty, 'KRW', { weightRules: rules }),
      400,
    );
  }
  await save();
  let f = await flight();
  const fm = await flight('merchant'),
    fd = await flight('driver');
  eq(fm.rates[0].weightRules.driver, undefined);
  eq(fd.rates[0].weightRules.merchant, undefined);
  eq(fm.rates[0].requiresMeasurements, true);
  for (const patch of [
    { measurements: undefined },
    { measurements: [] },
    { boxes: 3 },
    { weight: 10 },
    { measurements: [{ ...rows[0], lengthCm: 30.01 }, rows[1]] },
    { measurements: Array(51).fill(rows[0]), boxes: 51, weight: 51 },
    { measurements: [{ ...rows[0], count: 1.5 }, rows[1]] },
  ]) {
    await request(
      'merchant',
      '/api/orders',
      'POST',
      payload(f, 'KRW', patch),
      400,
    );
  }
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...base, requestId: uuid(), measurements: rows },
    400,
  );
  const p = payload(f);
  const oid = (await request('merchant', '/api/orders', 'POST', p)).id;
  eq((await request('merchant', '/api/orders', 'POST', p)).id, oid);
  const detail = (await request('merchant', `/api/orders/${oid}`)).order;
  eq(detail.weight, 11);
  eq(detail.fee, 1550);
  eq(detail.flight.merchant.quantity, 15.5);
  eq(detail.flight.merchant.weight.volumetricKg, 5.6);
  eq(detail.flight.merchant.weight.volumeM3, 0.028);
  eq(detail.flight.measurements, rows);
  eq(detail.flight.driver, undefined);
  await request('other', `/api/orders/${oid}`, 'GET', undefined, 403);
  const stored = await db
    .prepare('SELECT * FROM order_flights WHERE orderId=?')
    .bind(oid)
    .first();
  eq(JSON.parse(stored.measurements), rows);
  eq(JSON.parse(stored.weightSnapshot).merchant.pricedAt, detail.createdAt);

  // Revisions cover both the rate and its weight policy; stale clients cannot overwrite a new policy.
  const stale = ratePayload(f);
  await save('KRW', {
    weightRules: {
      ...weightRules,
      merchant: { ...weightRules.merchant, aggregation: 'shipment' },
    },
  });
  await request('admin', `/api/flights/${flightId}/rates`, 'POST', stale, 409);
  await request('merchant', '/api/orders', 'POST', payload(f), 409);
  f = await flight();
  const shipmentId = (
    await request('merchant', '/api/orders', 'POST', payload(f))
  ).id;
  eq((await request('merchant', `/api/orders/${shipmentId}`)).order.fee, 1100);
  eq((await request('merchant', `/api/orders/${oid}`)).order.fee, 1550);
  // A client that only changes the base rate must preserve the weight rules.
  await save('KRW', { weightRules: undefined, merchantRate: 200 });
  eq((await flight()).rates[0].weightRules.merchant.aggregation, 'shipment');

  for (const [currency, price, expected] of [
    ['CNY', 1.25, 1938],
    ['USD', 2.55, 3953],
    ['VND', 100, 1550],
  ]) {
    await save(currency, { merchantRate: price });
    const id = (
      await request(
        'merchant',
        '/api/orders',
        'POST',
        payload(await flight(), currency),
      )
    ).id;
    eq((await request('merchant', `/api/orders/${id}`)).order.fee, expected);
  }
  // Start is checked at order intake, not at flight departure. Expired policies reject without inserting data.
  for (const window of [
    { validFrom: utc(1), validUntil: utc(2) },
    { validFrom: utc(-2), validUntil: utc(-1) },
  ]) {
    await save('KRW', { weightRules: { ...weightRules, ...window } });
    const attempt = payload(await flight());
    await request('merchant', '/api/orders', 'POST', attempt, 409);
    eq(
      await db
        .prepare('SELECT id FROM orders WHERE id=?')
        .bind(attempt.requestId)
        .first(),
      null,
    );
  }
  // Actual-only and box/order rates remain usable without dimensions.
  await save('KRW', {
    weightRules: { ...weightRules, merchant: actual, driver: actual },
  });
  const actualId = (
    await request(
      'merchant',
      '/api/orders',
      'POST',
      payload(await flight(), 'KRW', { measurements: [] }),
    )
  ).id;
  eq((await request('merchant', `/api/orders/${actualId}`)).order.fee, 1100);
  await save('KRW', { merchantUnit: 'box', driverUnit: 'order' });
  eq(
    (await flight('merchant')).rates.find((r) => r.currency === 'KRW')
      .requiresMeasurements,
    false,
  );
  const boxId = (
    await request(
      'merchant',
      '/api/orders',
      'POST',
      payload(await flight(), 'KRW', { measurements: [] }),
    )
  ).id;
  eq((await request('merchant', `/api/orders/${boxId}`)).order.fee, 200);
  // Driver-only dimensional rules still require measurements without disclosing the driver's policy to the merchant.
  await save('KRW', {
    weightRules: {
      ...weightRules,
      merchant: actual,
      driver: weightRules.merchant,
    },
  });
  eq(
    (await flight('merchant')).rates.find((r) => r.currency === 'KRW')
      .requiresMeasurements,
    true,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(await flight(), 'KRW', { measurements: [] }),
    400,
  );

  // Complete the existing QR workflow and issue both directions from the frozen original quote.
  await request('driver', `/api/orders/${oid}`, 'PATCH', { action: 'claim', eta: utc(2) });
  await db
    .prepare('UPDATE orders SET pickupAt=? WHERE id=?')
    .bind(utc(-1), oid)
    .run();
  const driverOrder = (await request('driver', `/api/orders/${oid}`)).order;
  eq(driverOrder.fee, 110);
  eq(driverOrder.flight.driver.weight.chargeableKg, 11);
  eq(driverOrder.flight.merchant, undefined);
  for (const parcel of [1, 2])
    await request('driver', '/api/scan', 'POST', {
      code: `DBM:${driverOrder.qrToken}:${parcel}`,
      stage: 'pickup',
    });
  await request('driver', `/api/orders/${oid}`, 'PATCH', { action: 'arrive' });
  for (const parcel of [1, 2])
    await request('admin', '/api/scan', 'POST', {
      code: `DBM:${driverOrder.qrToken}:${parcel}`,
      stage: 'receive',
      hubId: hub,
    });
  const period = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
    .format(new Date(detail.deadline))
    .slice(0, 7);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
  }).format(new Date());
  const query = new URLSearchParams({ period, currency: 'KRW', flightId });
  const preview = await request('merchant', `/api/settlements?${query}`);
  eq(
    preview.lines.find((l) => l.orderId === oid).calculation.weight
      .chargeableKg,
    15.5,
  );
  const invoiceId = (
    await request('merchant', '/api/settlements', 'POST', {
      requestId: uuid(),
      currency: 'KRW',
      period,
      mode: 'per_order',
      dueDate: today,
      orderIds: [oid],
    })
  ).id;
  const invoice = await request('merchant', `/api/billing/${invoiceId}`);
  eq(invoice.invoice.total, 1550);
  eq(
    JSON.parse(invoice.lines[0].calculation).weight,
    detail.flight.merchant.weight,
  );
  const payId = (
    await request('admin', '/api/billing', 'POST', {
      requestId: uuid(),
      partnerId: driver,
      direction: 'payable',
      currency: 'KRW',
      period,
      mode: 'per_order',
      dueDate: today,
      lines: [{ orderId: oid, amount: 110 }],
    })
  ).id;
  eq(
    JSON.parse(
      (await request('driver', `/api/billing/${payId}`)).lines[0].calculation,
    ).weight,
    driverOrder.flight.driver.weight,
  );
  await save('KRW', { merchantRate: 999, driverRate: 99 });
  eq(
    (await request('merchant', `/api/billing/${invoiceId}`)).invoice.total,
    1550,
  );
  eq((await request('driver', `/api/billing/${payId}`)).invoice.total, 110);
  eq(
    (
      await db
        .prepare('SELECT weightSnapshot FROM order_flights WHERE orderId=?')
        .bind(oid)
        .first()
    ).weightSnapshot,
    stored.weightSnapshot,
  );
  eq(
    (await request('merchant', `/api/settlements?${query}`)).lines.find(
      (l) => l.orderId === oid,
    ).calculation.weight,
    detail.flight.merchant.weight,
  );
  return checks;
}
