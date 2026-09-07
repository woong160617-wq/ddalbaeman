import assert from 'node:assert/strict';
export async function testFlights({
  request,
  mf,
  users,
  db,
  base,
  merchant,
  other,
  driver,
  hub,
  secondHub,
}) {
  let checks = 0;
  const eq = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  };
  const uuid = () => crypto.randomUUID();
  const utc = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const schedule = {
    requestId: uuid(),
    code: 'TST101',
    airline: '시험 항공',
    origin: 'ICN',
    destination: 'PVG',
    departureAt: utc(8),
    arrivalAt: utc(10),
    cutoffAt: utc(6),
    timezone: 'Asia/Seoul',
    hubId: hub,
    status: 'open',
    note: '시험 항편',
  };
  await request(null, '/api/flights', 'GET', undefined, 401);
  await request('merchant', '/api/flights', 'POST', schedule, 403);
  await request('driver', '/api/flights', 'POST', schedule, 403);
  await request(
    'admin',
    '/api/flights',
    'POST',
    { ...schedule, origin: 'ICNN' },
    400,
  );
  await request(
    'admin',
    '/api/flights',
    'POST',
    { ...schedule, arrivalAt: schedule.cutoffAt },
    400,
  );
  await request(
    'admin',
    '/api/flights',
    'POST',
    { ...schedule, hubId: 'missing' },
    400,
  );
  const flightId = (await request('admin', '/api/flights', 'POST', schedule))
    .id;
  eq((await request('admin', '/api/flights', 'POST', schedule)).id, flightId);
  await request(
    'admin',
    '/api/flights',
    'POST',
    { ...schedule, requestId: uuid() },
    409,
  );
  async function flight(who = 'admin') {
    return (await request(who, '/api/flights?q=TST101')).flights.find(
      (f) => f.id === flightId,
    );
  }
  async function setRate(
    currency,
    merchantRate,
    driverRate,
    merchantUnit = 'kg',
    driverUnit = 'box',
  ) {
    const f = await flight();
    return request('admin', `/api/flights/${flightId}/rates`, 'POST', {
      currency,
      merchantRate,
      driverRate,
      merchantUnit,
      driverUnit,
      flightRevision: f.revision,
      revision: f.rates.find((r) => r.currency === currency)?.revision || '',
    });
  }
  const f0 = await flight();
  await request('merchant', `/api/flights/${flightId}/rates`, 'POST', {}, 403);
  await request(
    'admin',
    `/api/flights/${flightId}/rates`,
    'POST',
    {
      currency: 'KRW',
      merchantRate: 0,
      driverRate: 0,
      merchantUnit: 'kg',
      driverUnit: 'box',
      flightRevision: f0.revision,
    },
    400,
  );
  await setRate('KRW', 3000, 1000);
  await setRate('CNY', 1.25, 0.5);
  await setRate('USD', 2.55, 1.75);
  await setRate('VND', 50000, 15000, 'order', 'order');
  const f = await flight(),
    fm = await flight('merchant'),
    fd = await flight('driver');
  eq(f.rates.length, 4);
  eq(
    fm.rates.every((r) => r.merchant && !r.driver),
    true,
  );
  eq(
    fd.rates.every((r) => r.driver && !r.merchant),
    true,
  );
  await request('merchant', `/api/flights/${flightId}`, 'GET', undefined, 403);
  eq(
    (await request('admin', `/api/flights/${flightId}`)).events.length >= 5,
    true,
  );
  const otherFlight = (
    await request('admin', '/api/flights', 'POST', {
      ...schedule,
      requestId: uuid(),
      code: 'TST999',
      hubId: secondHub,
    })
  ).id;
  eq((await request('driver', '/api/flights?q=TST999')).flights.length, 0);
  await request('driver', `/api/flights/${otherFlight}`, 'GET', undefined, 403);
  const payload = (currency = 'KRW', current = f) => ({
    ...base,
    requestId: uuid(),
    flightId,
    flightRevision: current.revision,
    rateRevision: current.rates.find((r) => r.currency === currency)?.revision,
    hubId: secondHub,
    deadline: utc(20),
    pickupAt: utc(1),
    boxes: 2,
    weight: 1.25,
    currency,
    fee: 1,
    saveCustomer: false,
  });
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...payload(), flightRevision: 'stale' },
    409,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...payload(), rateRevision: 'stale' },
    409,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...payload(), weight: 1.234 },
    400,
  );
  const oid = (await request('merchant', '/api/orders', 'POST', payload())).id;
  const own = (await request('merchant', `/api/orders/${oid}`)).order;
  eq(own.hubId, hub);
  eq(own.deadline, schedule.cutoffAt);
  eq(own.fee, 3750);
  eq(own.flight.merchant.quantity, 1.25);
  eq(own.flight.driver, undefined);
  const offer = (await request('driver', '/api/workspace')).orders.find(
    (o) => o.id === oid,
  );
  eq(offer.fee, 2000);
  eq(offer.flight.merchant, undefined);
  eq(offer.flight.driver.amount, 2000);
  eq(offer.qrToken, '');
  await request('other', `/api/orders/${oid}`, 'GET', undefined, 403);
  // Expand this isolated fixture's capacity for the new flight, without altering operational data.
  await db
    .prepare('UPDATE partners SET capacity=10000,available=1 WHERE id=?')
    .bind(driver)
    .run();
  await request('driver', `/api/orders/${oid}`, 'PATCH', {
    action: 'claim',
    eta: utc(2),
  });
  await request(
    'admin',
    `/api/orders/${oid}`,
    'PATCH',
    { action: 'reschedule', deadline: utc(7), reason: 'test' },
    409,
  );
  const beforeChange = await flight();
  await request(
    'admin',
    `/api/flights/${flightId}`,
    'PATCH',
    { ...beforeChange, hubId: secondHub },
    409,
  );
  await request(
    'admin',
    `/api/flights/${flightId}`,
    'PATCH',
    { ...beforeChange, cutoffAt: utc(0.5) },
    409,
  );
  const cutoff = utc(7);
  await request('admin', `/api/flights/${flightId}`, 'PATCH', {
    ...beforeChange,
    cutoffAt: cutoff,
  });
  await request(
    'admin',
    `/api/flights/${flightId}`,
    'PATCH',
    { ...beforeChange, note: 'stale' },
    409,
  );
  eq((await request('driver', `/api/orders/${oid}`)).order.deadline, cutoff);
  eq(
    (await request('merchant', `/api/orders/${oid}`)).order.flight.cutoffAt,
    cutoff,
  );
  await setRate('KRW', 4000, 1200);
  eq((await request('merchant', `/api/orders/${oid}`)).order.fee, 3750);
  await request('merchant', '/api/orders', 'POST', payload(), 409);
  const fresh = await flight();
  const newId = (
    await request('merchant', '/api/orders', 'POST', payload('KRW', fresh))
  ).id;
  eq((await request('merchant', `/api/orders/${newId}`)).order.fee, 5000);
  for (const [currency, amount] of [
    ['CNY', 156],
    ['USD', 319],
    ['VND', 50000],
  ]) {
    const id = (
      await request('merchant', '/api/orders', 'POST', payload(currency, fresh))
    ).id;
    eq((await request('merchant', `/api/orders/${id}`)).order.fee, amount);
  }
  const period = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
    .format(new Date(cutoff))
    .slice(0, 7);
  const query = new URLSearchParams({
    period,
    currency: 'KRW',
    flightId,
    partnerId: merchant,
    direction: 'receivable',
  });
  await request(null, `/api/settlements?${query}`, 'GET', undefined, 401);
  const before = await request('merchant', `/api/settlements?${query}`);
  eq(before.total, 8750);
  eq(before.completedTotal, 0);
  eq(before.eligibleIds.length, 0);
  const driverBefore = await request('driver', `/api/settlements?${query}`);
  eq(driverBefore.direction, 'payable');
  eq(driverBefore.partnerId, driver);
  eq(driverBefore.total, 2000);
  eq((await request('other', `/api/settlements?${query}`)).lines.length, 0);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
  }).format(new Date());
  const issue = {
    requestId: uuid(),
    currency: 'KRW',
    period,
    mode: 'per_order',
    dueDate: today,
    orderIds: [oid],
    partnerId: other,
    amount: 1,
  };
  await request('driver', '/api/settlements', 'POST', issue, 403);
  await request('merchant', '/api/settlements', 'POST', issue, 409);
  // Complete the real QR workflow, one box at a time, then issue at the immutable price.
  // Advance this isolated order's ready time instead of making the test wait an hour.
  await db
    .prepare('UPDATE orders SET pickupAt=?,lastMutation=? WHERE id=?')
    .bind(utc(-1), uuid(), oid)
    .run();
  const token = (await request('driver', `/api/orders/${oid}`)).order.qrToken;
  for (const parcel of [1, 2])
    await request('driver', '/api/scan', 'POST', {
      code: `DBM:${token}:${parcel}`,
      stage: 'pickup',
    });
  await request('driver', `/api/orders/${oid}`, 'PATCH', { action: 'arrive' });
  for (const parcel of [1, 2])
    await request('admin', '/api/scan', 'POST', {
      code: `DBM:${token}:${parcel}`,
      stage: 'receive',
      hubId: hub,
    });
  const completed = await request('merchant', `/api/settlements?${query}`);
  eq(completed.completedTotal, 3750);
  eq(completed.eligibleIds, [oid]);
  await request('other', '/api/settlements', 'POST', issue, 409);
  await request(
    'merchant',
    '/api/settlements',
    'POST',
    { ...issue, orderIds: [oid, oid] },
    400,
  );
  const invoiceId = (
    await request('merchant', '/api/settlements', 'POST', issue)
  ).id;
  eq(
    (await request('merchant', '/api/settlements', 'POST', issue)).id,
    invoiceId,
  );
  const invoice = await request('merchant', `/api/billing/${invoiceId}`);
  eq(invoice.invoice.partnerId, merchant);
  eq(invoice.invoice.total, 3750);
  eq(JSON.parse(invoice.lines[0].calculation).unitPrice, 3000);
  await request(
    'merchant',
    '/api/settlements',
    'POST',
    { ...issue, requestId: uuid() },
    409,
  );
  await request('other', `/api/billing/${invoiceId}`, 'GET', undefined, 403);
  const candidates = await request(
    'admin',
    `/api/billing/candidates?${new URLSearchParams({ partnerId: driver, period, currency: 'KRW', direction: 'payable' })}`,
  );
  eq(candidates.orders.find((o) => o.id === oid).fee, 2000);
  const ap = {
    requestId: uuid(),
    partnerId: driver,
    direction: 'payable',
    currency: 'KRW',
    period,
    mode: 'per_order',
    dueDate: today,
    lines: [{ orderId: oid, amount: 1 }],
  };
  await request('admin', '/api/billing', 'POST', ap, 409);
  const payable = (
    await request('admin', '/api/billing', 'POST', {
      ...ap,
      lines: [{ orderId: oid, amount: 2000 }],
    })
  ).id;
  eq(
    JSON.parse(
      (await request('driver', `/api/billing/${payable}`)).lines[0].calculation,
    ).unitPrice,
    1000,
  );
  await setRate('KRW', 9000, 3000);
  eq(
    (await request('merchant', `/api/billing/${invoiceId}`)).invoice.total,
    3750,
  );
  eq(
    (await request('driver', `/api/settlements?${query}`)).lines[0].amount,
    2000,
  );
  const changed = await flight();
  const monthlyOrders = [];
  for (const weight of [2, 3]) {
    const id = (
      await request('merchant', '/api/orders', 'POST', {
        ...payload('KRW', changed),
        weight,
        boxes: 1,
      })
    ).id;
    await request('driver', `/api/orders/${id}`, 'PATCH', {
      action: 'claim',
      eta: utc(2),
    });
    await db
      .prepare('UPDATE orders SET pickupAt=?,lastMutation=? WHERE id=?')
      .bind(utc(-1), uuid(), id)
      .run();
    const token = (await request('driver', `/api/orders/${id}`)).order.qrToken;
    await request('driver', '/api/scan', 'POST', {
      code: `DBM:${token}:1`,
      stage: 'pickup',
    });
    await request('driver', `/api/orders/${id}`, 'PATCH', { action: 'arrive' });
    await request('admin', '/api/scan', 'POST', {
      code: `DBM:${token}:1`,
      stage: 'receive',
      hubId: hub,
    });
    monthlyOrders.push(id);
  }
  await request(
    'merchant',
    '/api/settlements',
    'POST',
    { ...issue, requestId: uuid(), orderIds: monthlyOrders },
    400,
  );
  const monthlyResponses = await Promise.all(
    [uuid(), uuid()].map((requestId) =>
      mf.dispatchFetch('https://test.local/api/settlements', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': users.merchant,
          'oai-authenticated-user-email': 'merchant@example.test',
        },
        body: JSON.stringify({
          ...issue,
          requestId,
          mode: 'monthly',
          orderIds: monthlyOrders,
        }),
      }),
    ),
  );
  eq(
    monthlyResponses.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  const monthlyResults = await Promise.all(
    monthlyResponses.map((r) => r.json()),
  );
  const monthlyInvoice = await request(
    'merchant',
    `/api/billing/${monthlyResults.find((r) => r.id).id}`,
  );
  eq(monthlyInvoice.invoice.total, 45000);
  eq(monthlyInvoice.invoice.mode, 'monthly');
  eq(monthlyInvoice.lines.length, 2);
  await request('admin', `/api/flights/${flightId}`, 'PATCH', {
    ...changed,
    status: 'closed',
  });
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload('KRW', await flight()),
    409,
  );
  eq(
    (await request('merchant', '/api/flights?open=1&q=TST101')).flights.length,
    0,
  );
  const cancelled = await flight();
  await request('admin', `/api/flights/${flightId}`, 'PATCH', {
    ...cancelled,
    status: 'cancelled',
  });
  await request(
    'driver',
    `/api/orders/${newId}`,
    'PATCH',
    { action: 'claim', eta: utc(2) },
    409,
  );
  eq(
    (await request('driver', '/api/workspace')).orders.find(
      (o) => o.id === newId,
    ).flight.status,
    'cancelled',
  );
  const ended = await flight();
  await request(
    'admin',
    `/api/flights/${flightId}/rates`,
    'POST',
    {
      currency: 'KRW',
      merchantRate: 1,
      driverRate: 1,
      merchantUnit: 'kg',
      driverUnit: 'box',
      flightRevision: ended.revision,
    },
    409,
  );
  // Concurrent schedule changes use revisions; exactly one wins.
  const raceFlight = (await request('admin', '/api/flights?q=TST999'))
    .flights[0];
  const responses = await Promise.all(
    ['first', 'second'].map((note) =>
      mf.dispatchFetch(`https://test.local/api/flights/${otherFlight}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': users.admin,
          'oai-authenticated-user-email': 'owner@example.test',
        },
        body: JSON.stringify({ ...raceFlight, note }),
      }),
    ),
  );
  eq(
    responses.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  await Promise.all(responses.map((r) => r.text()));
  return checks;
}
