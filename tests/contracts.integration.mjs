import assert from 'node:assert/strict';
export async function testContracts({
  request,
  db,
  base,
  hub,
  driver,
  mf,
  users,
}) {
  let checks = 0;
  const eq = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  };
  const uuid = () => crypto.randomUUID();
  const utc = (h) =>
    new Date(
      Math.floor((Date.now() + h * 3600000) / 60000) * 60000,
    ).toISOString();
  const merchantId = (await request('merchant', '/api/workspace')).member
    .partnerId;
  const otherId = (await request('other', '/api/workspace')).member.partnerId;
  const flightId = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'CTR901',
      airline: '계약 시험',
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
  const f = async (who = 'admin', suffix = '') =>
    (await request(who, '/api/flights?q=CTR901' + suffix)).flights[0];
  const list = async (m = merchantId, currency = 'KRW') =>
    request(
      'admin',
      `/api/flights/${flightId}/contracts?merchantId=${m}&currency=${currency}`,
    );
  const saveRate = async (currency = 'KRW', patch = {}) => {
    const current = await f();
    return request('admin', `/api/flights/${flightId}/rates`, 'POST', {
      currency,
      merchantUnit: 'kg',
      merchantRate: 100,
      driverUnit: 'kg',
      driverRate: 10,
      revision:
        current.rates.find((r) => r.currency === currency)?.revision || '',
      flightRevision: current.revision,
      ...patch,
    });
  };
  const terms = {
    merchantId,
    currency: 'KRW',
    name: 'A공장 계약',
    validFrom: utc(-1),
    validUntil: utc(3),
    unit: 'kg',
    tiers: [
      { upTo: 10, unitPrice: 100 },
      { upTo: null, unitPrice: 80 },
    ],
    active: 1,
  };
  const save = async (patch = {}, prior) =>
    request(
      'admin',
      `/api/flights/${flightId}/contracts${prior ? '/' + prior.id : ''}`,
      prior ? 'PATCH' : 'POST',
      {
        ...terms,
        ...patch,
        requestId: uuid(),
        flightRevision: (await f()).revision,
        revision: prior?.revision,
      },
    );
  const payload = (flight, patch = {}) => {
    const r = flight.rates.find(
      (r) => r.currency === (patch.currency || 'KRW'),
    );
    return {
      ...base,
      requestId: uuid(),
      flightId,
      flightRevision: flight.revision,
      rateRevision: r.revision,
      currency: r.currency,
      weight: 10.01,
      boxes: 1,
      fee: 1,
      contractId: r.contract?.id,
      contractRevision: r.contract?.revision,
      quotedAmount: 881,
      ...patch,
    };
  };
  const included = { minimumAmount: 0, fuelMode: 'included', periods: [] };
  await saveRate('KRW', {
    tariffRules: {
      version: 1,
      merchant: {
        minimumAmount: 500,
        fuelMode: 'separate',
        periods: [
          {
            label: '운임 공통',
            validFrom: utc(-2),
            validUntil: utc(5),
            basisPoints: 1000,
            source: '시험',
          },
        ],
      },
      driver: included,
    },
  });
  const staleDefault = await f('merchant');
  const created = await save();
  let a = (await list()).contracts.find((c) => c.id === created.id);
  for (const who of ['merchant', 'driver']) {
    await request(
      who,
      `/api/flights/${flightId}/contracts?merchantId=${merchantId}&currency=KRW`,
      'GET',
      undefined,
      403,
    );
    await request(
      who,
      `/api/flights/${flightId}/contracts`,
      'POST',
      { ...terms, requestId: uuid(), flightRevision: (await f()).revision },
      403,
    );
  }
  await request(
    'other',
    `/api/flights?merchantId=${merchantId}`,
    'GET',
    undefined,
    403,
  );
  await request(
    'driver',
    `/api/flights?merchantId=${merchantId}`,
    'GET',
    undefined,
    403,
  );
  await request('merchant', '/api/orders', 'POST', payload(staleDefault), 409);
  await request(
    'admin',
    `/api/flights/${flightId}/contracts`,
    'POST',
    { ...terms, requestId: uuid(), flightRevision: (await f()).revision },
    409,
  );
  await save({
    merchantId: otherId,
    name: 'B공장 계약',
    tiers: [{ upTo: null, unitPrice: 50 }],
  });
  let fm = await f('merchant');
  const fo = await f('other');
  eq(fm.rates[0].contract.name, 'A공장 계약');
  eq(fo.rates[0].contract.name, 'B공장 계약');
  eq((await f('driver')).rates[0].contract, undefined);
  eq(
    (await f('admin', '&merchantId=' + otherId)).rates[0].contract.merchantId,
    otherId,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(fm, {
      contractId: fo.rates[0].contract.id,
      contractRevision: fo.rates[0].contract.revision,
    }),
    409,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(fm, { contractId: undefined, contractRevision: undefined }),
    409,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(fm, { quotedAmount: 1 }),
    409,
  );
  const orderRequest = payload(fm);
  const oid = (await request('merchant', '/api/orders', 'POST', orderRequest))
    .id;
  eq((await request('merchant', '/api/orders', 'POST', orderRequest)).id, oid);
  const detail = (await request('merchant', `/api/orders/${oid}`)).order;
  eq(detail.fee, 881);
  eq(detail.flight.merchant.contract.bandIndex, 1);
  eq(detail.flight.merchant.unitPrice, 80);
  eq(detail.flight.merchant.tariff.baseAmount, 801);
  eq(detail.flight.merchant.tariff.fuelAmount, 80);
  eq(detail.flight.merchant.contract.merchantId, merchantId);
  const boundaryId = (
    await request(
      'merchant',
      '/api/orders',
      'POST',
      payload(fm, { weight: 10, quotedAmount: 1100 }),
    )
  ).id;
  eq(
    (await request('merchant', `/api/orders/${boundaryId}`)).order.flight
      .merchant.contract.bandIndex,
    0,
  );
  const otherOrder = (
    await request(
      'other',
      '/api/orders',
      'POST',
      payload(fo, { weight: 11, quotedAmount: 605 }),
    )
  ).id;
  eq(
    (await request('other', `/api/orders/${otherOrder}`)).order.flight.merchant
      .unitPrice,
    50,
  );
  const snapshot = (
    await db
      .prepare('SELECT contractSnapshot FROM order_flights WHERE orderId=?')
      .bind(oid)
      .first()
  ).contractSnapshot;
  await save(
    { name: '수정된 A 계약', tiers: [{ upTo: null, unitPrice: 70 }] },
    a,
  );
  await request(
    'admin',
    `/api/flights/${flightId}/contracts/${a.id}`,
    'PATCH',
    { ...terms, revision: a.revision, flightRevision: (await f()).revision },
    409,
  );
  await request('merchant', '/api/orders', 'POST', payload(fm), 409);
  eq(
    (await request('merchant', `/api/orders/${oid}`)).order.flight.merchant
      .contract.name,
    'A공장 계약',
  );
  a = (await list()).contracts.find((c) => c.id === a.id);
  fm = await f('merchant');
  await save({ active: 0 }, a);
  eq((await f('merchant')).rates[0].contract, undefined);
  await request(
    'merchant',
    '/api/orders',
    'POST',
    payload(fm, { weight: 1, quotedAmount: 550 }),
    409,
  );
  const defaultOrder = (
    await request(
      'merchant',
      '/api/orders',
      'POST',
      payload(await f('merchant'), { weight: 1, quotedAmount: 550 }),
    )
  ).id;
  eq(
    (await request('merchant', `/api/orders/${defaultOrder}`)).order.flight
      .merchant.contract,
    undefined,
  );
  // Two administrators starting from one revision cannot create overlapping contracts.
  const revision = (await f()).revision;
  const racing = await Promise.all(
    [1, 2].map((i) =>
      mf.dispatchFetch(`https://test.local/api/flights/${flightId}/contracts`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': users.admin,
          'oai-authenticated-user-email': users.admin + '@example.test',
        },
        body: JSON.stringify({
          ...terms,
          name: '동시 계약 ' + i,
          requestId: uuid(),
          flightRevision: revision,
        }),
      }),
    ),
  );
  eq(
    racing.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  for (const response of racing) await response.json();
  eq((await list()).contracts.filter((c) => c.active).length, 1);
  for (const currency of ['CNY', 'USD', 'VND']) {
    await saveRate(currency);
    await save({
      currency,
      name: currency + ' 계약',
      tiers: [{ upTo: null, unitPrice: 123 }],
    });
    const key = (
      await request(
        'merchant',
        '/api/orders',
        'POST',
        payload(await f('merchant'), {
          currency,
          weight: 1.5,
          quotedAmount: 185,
        }),
      )
    ).id;
    const c = (await request('merchant', `/api/orders/${key}`)).order.flight
      .merchant;
    eq(c.amount, 185);
    eq(c.contract.currency, currency);
  }
  await request('driver', `/api/orders/${oid}`, 'PATCH', {
    action: 'claim',
    eta: utc(2),
  });
  await db
    .prepare('UPDATE orders SET pickupAt=? WHERE id=?')
    .bind(utc(-1), oid)
    .run();
  const driverOrder = (await request('driver', `/api/orders/${oid}`)).order;
  eq(driverOrder.fee, 100);
  eq(driverOrder.flight.driver.contract, undefined);
  eq(driverOrder.flight.merchant, undefined);
  await request('driver', '/api/scan', 'POST', {
    code: `DBM:${driverOrder.qrToken}:1`,
    stage: 'pickup',
  });
  await request('driver', `/api/orders/${oid}`, 'PATCH', { action: 'arrive' });
  await request('admin', '/api/scan', 'POST', {
    code: `DBM:${driverOrder.qrToken}:1`,
    stage: 'receive',
    hubId: hub,
  });
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
  }).format(new Date());
  const period = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
    .format(new Date(detail.deadline))
    .slice(0, 7);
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
  eq(invoice.invoice.total, 881);
  const payId = (
    await request('admin', '/api/billing', 'POST', {
      requestId: uuid(),
      partnerId: driver,
      direction: 'payable',
      currency: 'KRW',
      period,
      mode: 'per_order',
      dueDate: today,
      lines: [{ orderId: oid, amount: 100 }],
    })
  ).id;
  const payable = await request('driver', `/api/billing/${payId}`);
  eq(payable.invoice.total, 100);
  eq(JSON.parse(payable.lines[0].calculation).contract, undefined);
  eq(
    JSON.parse(invoice.lines[0].calculation).contract,
    detail.flight.merchant.contract,
  );
  await saveRate('KRW', { merchantRate: 999 });
  eq(
    (await request('merchant', `/api/billing/${invoiceId}`)).invoice.total,
    881,
  );
  eq(
    (
      await db
        .prepare('SELECT contractSnapshot FROM order_flights WHERE orderId=?')
        .bind(oid)
        .first()
    ).contractSnapshot,
    snapshot,
  );
  return checks;
}
