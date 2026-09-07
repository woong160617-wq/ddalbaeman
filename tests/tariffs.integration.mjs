import assert from 'node:assert/strict';
export async function testTariffs({ request, db, base, hub, driver }) {
  let checks = 0;
  const eq = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  };
  const uuid = () => crypto.randomUUID();
  const utc = (hours) =>
    new Date(
      Math.floor((Date.now() + hours * 3600000) / 60000) * 60000,
    ).toISOString();
  const flightId = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'FUEL901',
      airline: '요율 시험',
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
  const included = { minimumAmount: 0, fuelMode: 'included', periods: [] };
  const period = {
    label: '시험 확정 계약',
    validFrom: utc(-1),
    validUntil: utc(1),
    basisPoints: 1250,
    source: '업주 청구 계약',
  };
  const rules = {
    version: 1,
    merchant: {
      minimumAmount: 10000,
      fuelMode: 'separate',
      periods: [
        period,
        {
          ...period,
          validFrom: period.validUntil,
          validUntil: utc(4),
          basisPoints: 2000,
        },
      ],
    },
    driver: {
      minimumAmount: 4000,
      fuelMode: 'separate',
      periods: [
        { ...period, basisPoints: 250, source: '기사 지급 계약 비공개' },
      ],
    },
  };
  const flight = async (who = 'admin') =>
    (await request(who, '/api/flights?q=FUEL901')).flights[0];
  const divider = (currency) => (['USD', 'CNY'].includes(currency) ? 100 : 1);
  const ratePayload = (f, currency = 'KRW', patch = {}) => ({
    currency,
    merchantUnit: 'kg',
    merchantRate: 2000 / divider(currency),
    driverUnit: 'kg',
    driverRate: 1000 / divider(currency),
    flightRevision: f.revision,
    revision: f.rates.find((r) => r.currency === currency)?.revision || '',
    tariffRules: rules,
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
    weight: 3,
    boxes: 1,
    fee: 1,
    quotedAmount: 11250,
    tariffSnapshot: { merchant: { totalAmount: 1 } },
    ...patch,
  });
  const initial = await flight();
  for (const who of ['merchant', 'driver'])
    await request(
      who,
      `/api/flights/${flightId}/rates`,
      'POST',
      ratePayload(initial),
      403,
    );
  for (const tariffRules of [
    null,
    { ...rules, version: 2 },
    { ...rules, merchant: { ...rules.merchant, minimumAmount: 0.5 } },
    { ...rules, merchant: { ...rules.merchant, periods: [period, period] } },
    { ...rules, driver: { ...rules.driver, periods: [] } },
  ])
    await request(
      'admin',
      `/api/flights/${flightId}/rates`,
      'POST',
      ratePayload(initial, 'KRW', { tariffRules }),
      400,
    );
  eq((await flight()).revision, initial.revision);

  const fixtures = [];
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    await save(currency);
    const f = await flight();
    const m = (await flight('merchant')).rates.find(
      (r) => r.currency === currency,
    );
    const d = (await flight('driver')).rates.find(
      (r) => r.currency === currency,
    );
    eq(m.tariffRules.driver, undefined);
    eq(d.tariffRules.merchant, undefined);
    eq(JSON.stringify(m).includes('기사 지급 계약'), false);
    eq(JSON.stringify(d).includes('업주 청구 계약'), false);
    for (const quotedAmount of [undefined, 11249, 1, '11250'])
      await request(
        'merchant',
        '/api/orders',
        'POST',
        payload(f, currency, { quotedAmount }),
        409,
      );
    const p = payload(f, currency);
    const oid = (await request('merchant', '/api/orders', 'POST', p)).id;
    eq((await request('merchant', '/api/orders', 'POST', p)).id, oid);
    const order = (await request('merchant', `/api/orders/${oid}`)).order;
    eq(order.fee, 11250);
    eq(order.flight.merchant.tariff.baseAmount, 6000);
    eq(order.flight.merchant.tariff.minimumTopUp, 4000);
    eq(order.flight.merchant.tariff.fuelAmount, 1250);
    eq(order.flight.merchant.tariff.period.source, '업주 청구 계약');
    eq(order.flight.merchant.tariff.pricedAt, order.createdAt);
    eq(order.flight.driver, undefined);
    await request('other', `/api/orders/${oid}`, 'GET', undefined, 403);
    const stored = await db
      .prepare('SELECT tariffSnapshot FROM order_flights WHERE orderId=?')
      .bind(oid)
      .first();
    eq(JSON.parse(stored.tariffSnapshot).driver.totalAmount, 4100);
    fixtures.push({ currency, oid, order, snapshot: stored.tariffSnapshot });
  }
  const staleFlight = await flight();
  await save('KRW', {
    tariffRules: {
      ...rules,
      merchant: { ...rules.merchant, minimumAmount: 20000 },
    },
  });
  await request(
    'admin',
    `/api/flights/${flightId}/rates`,
    'POST',
    ratePayload(staleFlight),
    409,
  );
  await request('merchant', '/api/orders', 'POST', payload(staleFlight), 409);
  // Updating the base price from an older client preserves the saved tariff rules.
  await save('KRW', { tariffRules: undefined });
  eq(
    (await flight()).rates.find((r) => r.currency === 'KRW').tariffRules
      .merchant.minimumAmount,
    20000,
  );
  const incomplete = {
    ...rules,
    merchant: {
      ...rules.merchant,
      periods: [{ ...period, validFrom: utc(2), validUntil: utc(3) }],
    },
  };
  await save('KRW', { tariffRules: incomplete });
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(await flight()),
    409,
  );
  // Driver coverage is enforced too, without revealing the driver's rate to a merchant.
  await save('KRW', {
    tariffRules: {
      ...rules,
      driver: {
        ...rules.driver,
        periods: [{ ...period, validFrom: utc(-3), validUntil: utc(-2) }],
      },
    },
  });
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(await flight()),
    409,
  );
  await save('KRW', {
    merchantUnit: 'box',
    driverUnit: 'order',
    tariffRules: {
      version: 1,
      merchant: { ...included, minimumAmount: 5000 },
      driver: included,
    },
  });
  const noFuel = (
    await request(
      'merchant',
      '/api/orders',
      'POST',
      payload(await flight(), 'KRW', { quotedAmount: 5000 }),
    )
  ).id;
  eq((await request('merchant', `/api/orders/${noFuel}`)).order.fee, 5000);
  // A legacy record with an empty snapshot remains readable with its original amount.
  await db
    .prepare("UPDATE order_flights SET tariffSnapshot='{}' WHERE orderId=?")
    .bind(noFuel)
    .run();
  eq(
    (await request('merchant', `/api/orders/${noFuel}`)).order.flight.merchant
      .tariff,
    undefined,
  );
  const periodMonth = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
  })
    .format(new Date(fixtures[0].order.deadline))
    .slice(0, 7);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
  }).format(new Date());
  const beforeReport = await request(
    'admin',
    `/api/billing/report?period=${periodMonth}`,
  );
  for (const { currency, oid, order, snapshot } of fixtures) {
    await request('driver', `/api/orders/${oid}`, 'PATCH', {
      action: 'claim',
      eta: utc(2),
    });
    await db
      .prepare('UPDATE orders SET pickupAt=? WHERE id=?')
      .bind(utc(-1), oid)
      .run();
    const driverOrder = (await request('driver', `/api/orders/${oid}`)).order;
    eq(driverOrder.fee, 4100);
    eq(driverOrder.flight.driver.tariff.fuelBasisPoints, 250);
    eq(driverOrder.flight.merchant, undefined);
    await request('driver', '/api/scan', 'POST', {
      code: `DBM:${driverOrder.qrToken}:1`,
      stage: 'pickup',
    });
    await request('driver', `/api/orders/${oid}`, 'PATCH', {
      action: 'arrive',
    });
    await request('admin', '/api/scan', 'POST', {
      code: `DBM:${driverOrder.qrToken}:1`,
      stage: 'receive',
      hubId: hub,
    });
    const query = new URLSearchParams({
      period: periodMonth,
      currency,
      flightId,
    });
    const preview = await request('merchant', `/api/settlements?${query}`);
    eq(
      preview.lines.find((l) => l.orderId === oid).calculation.tariff,
      order.flight.merchant.tariff,
    );
    const mode = currency === 'KRW' ? 'per_order' : 'monthly';
    const invoiceId = (
      await request('merchant', '/api/settlements', 'POST', {
        requestId: uuid(),
        currency,
        period: periodMonth,
        mode,
        dueDate: today,
        orderIds: [oid],
      })
    ).id;
    const invoice = await request('merchant', `/api/billing/${invoiceId}`);
    eq(invoice.invoice.total, 11250);
    eq(
      JSON.parse(invoice.lines[0].calculation).tariff,
      order.flight.merchant.tariff,
    );
    const payId = (
      await request('admin', '/api/billing', 'POST', {
        requestId: uuid(),
        partnerId: driver,
        direction: 'payable',
        currency,
        period: periodMonth,
        mode,
        dueDate: today,
        lines: [{ orderId: oid, amount: 4100 / divider(currency) }],
      })
    ).id;
    const pay = await request('driver', `/api/billing/${payId}`);
    eq(pay.invoice.total, 4100);
    eq(
      JSON.parse(pay.lines[0].calculation).tariff,
      driverOrder.flight.driver.tariff,
    );
    // Later rate changes must not alter invoices, payables, or either calculation snapshot.
    await save(currency, {
      tariffRules: { version: 1, merchant: included, driver: included },
      merchantRate: 999,
      driverRate: 1,
    });
    eq(
      (await request('merchant', `/api/billing/${invoiceId}`)).invoice.total,
      11250,
    );
    eq((await request('driver', `/api/billing/${payId}`)).invoice.total, 4100);
    eq(
      (
        await db
          .prepare('SELECT tariffSnapshot FROM order_flights WHERE orderId=?')
          .bind(oid)
          .first()
      ).tariffSnapshot,
      snapshot,
    );
  }
  const afterReport = await request(
    'admin',
    `/api/billing/report?period=${periodMonth}`,
  );
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    const before = beforeReport.rows.find((r) => r.currency === currency);
    const after = afterReport.rows.find((r) => r.currency === currency);
    eq(after.revenue - before.revenue, 11250);
    eq(after.purchase - before.purchase, 4100);
    eq(after.receivable - before.receivable, 11250);
    eq(after.payable - before.payable, 4100);
  }
  return checks;
}
