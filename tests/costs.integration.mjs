import assert from 'node:assert/strict';
export async function testCosts({ request, db, base, hub, driver, mf, users }) {
  let checks = 0;
  const eq = (a, b) => {
      assert.deepEqual(a, b);
      checks++;
    },
    uuid = () => crypto.randomUUID();
  const day = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Seoul',
    }).format(new Date()),
    period = day.slice(0, 7),
    utc = (h) =>
      new Date(
        Math.floor((Date.now() + h * 3600000) / 60000) * 60000,
      ).toISOString();
  const merchantId = (await request('merchant', '/api/workspace')).member
      .partnerId,
    otherId = (await request('other', '/api/workspace')).member.partnerId;
  const fid = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'COST303',
      airline: '원가 시험',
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
  const flight = async () =>
    (await request('admin', '/api/flights?q=COST303')).flights[0];
  const actual = {
    basis: 'actual',
    divisor: 5000,
    aggregation: 'shipment',
    roundingKg: 0.01,
  };
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    const cents = ['CNY', 'USD'].includes(currency) ? 100 : 1;
    await request('admin', '/api/flights/' + fid + '/rates', 'POST', {
      flightRevision: (await flight()).revision,
      revision: '',
      currency,
      merchantUnit: 'kg',
      merchantRate: 100 / cents,
      driverUnit: 'kg',
      driverRate: 10 / cents,
      weightRules: {
        version: 1,
        name: '원가 시험',
        validFrom: null,
        validUntil: null,
        merchant: actual,
        driver: actual,
      },
    });
  }
  const make = async (
    who = 'merchant',
    currency = 'KRW',
    weight = 3,
    boxes = 1,
  ) => {
    const f = await flight(),
      r = f.rates.find((r) => r.currency === currency);
    return (
      await request(who, '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        flightId: fid,
        flightRevision: f.revision,
        rateRevision: r.revision,
        currency,
        weight,
        boxes,
        deadline: f.cutoffAt,
        saveCustomer: false,
        quotedAmount: weight * 100,
      })
    ).id;
  };
  const oid = await make(),
    otherOrder = await make('other', 'KRW', 9, 3);
  const supplierPayload = {
    requestId: uuid(),
    name: '시험 콘솔 공급처',
    kind: 'consol',
    contact: '시험 담당자',
    note: '',
    active: true,
  };
  for (const who of ['merchant', 'driver', null]) {
    await request(
      who,
      '/api/costs/suppliers',
      'GET',
      undefined,
      who ? 403 : 401,
    );
    await request(
      who,
      '/api/costs/report?flightId=' + fid,
      'GET',
      undefined,
      who ? 403 : 401,
    );
    await request(who, '/api/costs', 'GET', undefined, who ? 403 : 401);
    await request(
      who,
      '/api/costs/suppliers',
      'POST',
      supplierPayload,
      who ? 403 : 401,
    );
  }
  const supplierId = (
    await request('admin', '/api/costs/suppliers', 'POST', supplierPayload)
  ).id;
  await request('admin', '/api/costs/suppliers', 'POST', supplierPayload);
  await request(
    'admin',
    '/api/costs/suppliers',
    'POST',
    { ...supplierPayload, name: '다른 이름' },
    409,
  );
  const supplier = async () =>
    (await request('admin', '/api/costs/suppliers?q=시험 콘솔 공급처')).rows[0];
  await request(
    'admin',
    '/api/costs/suppliers/' + supplierId,
    'PATCH',
    { ...supplierPayload, revision: 'stale' },
    409,
  );
  const initialFinance = await request(
    'admin',
    '/api/billing/report?period=' + period,
  );
  const draft = (currency = 'KRW', extra = {}) => ({
    requestId: uuid(),
    supplierId,
    flightId: fid,
    category: 'air',
    currency,
    amount: 101 / (['USD', 'CNY'].includes(currency) ? 100 : 1),
    documentNo: uuid(),
    lineNumber: 1,
    period,
    dueDate: '2020-01-01',
    note: '정상 공급처 청구 확인',
    method: 'weight',
    scope: 'flight',
    orderIds: [],
    ...extra,
  });
  const preview = (payload) =>
    request('admin', '/api/costs', 'POST', { ...payload, action: 'preview' });
  const create = async (payload) => {
    const p = await preview(payload);
    await request('admin', '/api/costs', 'POST', {
      ...payload,
      action: 'create',
      previewToken: p.token,
    });
    return p;
  };
  const info = (id) => request('admin', '/api/costs/' + id);
  const costs = [];
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    const d = draft(currency),
      p = await create(d);
    costs.push(d);
    eq(p.allocations.find((a) => a.orderId === oid).amount, 25);
    eq(p.allocations.find((a) => a.orderId === otherOrder).amount, 76);
    const before = await info(d.requestId);
    eq(before.cost.amount, 101);
    eq(before.runs.length, 1);
    await request('admin', '/api/costs', 'POST', {
      ...d,
      action: 'create',
      previewToken: p.token,
    });
    eq((await info(d.requestId)).runs.length, 1);
    await request(
      'admin',
      '/api/costs',
      'POST',
      { ...d, amount: 999, action: 'create', previewToken: p.token },
      409,
    );
    const duplicate = { ...d, requestId: uuid() },
      dp = await preview(duplicate);
    await request(
      'admin',
      '/api/costs',
      'POST',
      { ...duplicate, action: 'create', previewToken: dp.token },
      409,
    );
  }
  const afterFinance = await request(
    'admin',
    '/api/billing/report?period=' + period,
  );
  for (const c of ['KRW', 'CNY', 'USD', 'VND']) {
    const b = initialFinance.rows.find((r) => r.currency === c),
      a = afterFinance.rows.find((r) => r.currency === c);
    eq(a.purchase - b.purchase, 101);
    eq(a.payable - b.payable, 101);
    eq(a.overduePayable - b.overduePayable, 101);
    eq(a.supplierCost, 101);
    const tb =
        initialFinance.trend.find(
          (r) => r.currency === c && r.period === period,
        )?.purchase || 0,
      ta =
        afterFinance.trend.find((r) => r.currency === c && r.period === period)
          ?.purchase || 0;
    eq(ta - tb, 101);
  }
  for (const who of ['merchant', 'driver', null]) {
    const status = who ? 403 : 401;
    await request(
      who,
      '/api/costs/' + costs[0].requestId,
      'GET',
      undefined,
      status,
    );
    await request(
      who,
      '/api/costs/candidates?flightId=' + fid,
      'GET',
      undefined,
      status,
    );
    await request(
      who,
      '/api/costs',
      'POST',
      { ...costs[0], action: 'create' },
      status,
    );
    await request(
      who,
      '/api/costs/' + costs[0].requestId,
      'PATCH',
      { action: 'void', reason: '권한 시험', revision: 'x' },
      status,
    );
    await request(
      who,
      '/api/costs/' + costs[0].requestId + '/payments',
      'POST',
      {},
      status,
    );
  }
  for (const change of [
    { amount: '1' },
    { amount: 0 },
    { currency: 'EUR' },
    { lineNumber: 0 },
    { method: 'direct', scope: 'selected', orderIds: [] },
    { method: 'equal', scope: 'selected', orderIds: [oid, oid] },
  ])
    await request(
      'admin',
      '/api/costs',
      'POST',
      { ...draft(), ...change, action: 'preview' },
      400,
    );
  await request(
    'admin',
    '/api/costs',
    'POST',
    { ...draft(), action: 'create', previewToken: 'forged' },
    409,
  );
  const foreign = await db
    .prepare('SELECT orderId FROM order_flights WHERE flightId<>? LIMIT 1')
    .bind(fid)
    .first();
  await request(
    'admin',
    '/api/costs',
    'POST',
    {
      ...draft(),
      action: 'preview',
      method: 'direct',
      scope: 'selected',
      orderIds: [foreign.orderId],
    },
    409,
  );
  const unbilled = (await request('admin', '/api/costs/report?flightId=' + fid))
    .rows;
  eq(unbilled.length, 8);
  eq(
    unbilled.find((r) => r.merchantId === merchantId && r.currency === 'KRW')
      .unbilledRevenue,
    300,
  );
  eq(
    unbilled.find((r) => r.merchantId === otherId && r.currency === 'KRW')
      .unbilledDriverCost,
    90,
  );
  eq(
    unbilled.every(
      (r) => r.revenue === 0 && r.driverCost === 0 && r.foreignCurrency,
    ),
    true,
  );
  await request(
    'merchant',
    '/api/orders/' + oid,
    'PATCH',
    { action: 'cancel', reason: '원가 연결 취소 방지' },
    409,
  );
  // A newly added order invalidates a full-flight preview, while saved shares remain frozen.
  const stale = draft(),
    sp = await preview(stale),
    newOrder = await make('merchant', 'CNY', 6, 2);
  await request(
    'admin',
    '/api/costs',
    'POST',
    { ...stale, action: 'create', previewToken: sp.token },
    409,
  );
  eq((await info(costs[0].requestId)).allocations.length, 2);
  // Supplier edits/disable invalidate previews and do not rewrite posted supplier snapshots.
  const sd = draft(),
    svp = await preview(sd),
    s = await supplier();
  await request('admin', '/api/costs/suppliers/' + supplierId, 'PATCH', {
    ...s,
    active: false,
    revision: s.revision,
  });
  await request(
    'admin',
    '/api/costs',
    'POST',
    { ...sd, action: 'create', previewToken: svp.token },
    409,
  );
  eq(
    (await request('admin', '/api/costs/suppliers?active=1')).rows.some(
      (s) => s.id === supplierId,
    ),
    false,
  );
  const s2 = await supplier();
  await request('admin', '/api/costs/suppliers/' + supplierId, 'PATCH', {
    ...s2,
    active: true,
    revision: s2.revision,
  });
  await request(
    'admin',
    '/api/costs',
    'POST',
    { ...sd, action: 'create', previewToken: svp.token },
    409,
  );
  // Reallocation is versioned, can be retried, and does not double count costs.
  const c0 = costs[0].requestId,
    old = await info(c0);
  const alloc = {
    action: 'previewAllocation',
    requestId: uuid(),
    revision: old.cost.revision,
    method: 'direct',
    scope: 'selected',
    orderIds: [newOrder],
    reason: '현지 배송 건으로 직접 배부',
  };
  const ap = await request('admin', '/api/costs/' + c0, 'PATCH', alloc);
  const apply = { ...alloc, action: 'allocate', previewToken: ap.token };
  await request('admin', '/api/costs/' + c0, 'PATCH', apply);
  await request('admin', '/api/costs/' + c0, 'PATCH', apply);
  eq((await info(c0)).runs.length, 2);
  eq(
    (await info(c0)).allocations.map((a) => a.orderId),
    [newOrder],
  );
  eq(
    (await request('admin', '/api/costs/' + c0 + '?runId=' + old.run.id))
      .allocations,
    old.allocations,
  );
  await request(
    'admin',
    '/api/costs/' + c0 + '?runId=' + (await info(costs[1].requestId)).run.id,
    'GET',
    undefined,
    404,
  );
  eq(
    (await request('admin', '/api/billing/report?period=' + period)).rows.find(
      (r) => r.currency === 'KRW',
    ).supplierCost,
    101,
  );
  const common = draft('USD', {
    method: 'unallocated',
    scope: 'flight',
    orderIds: [],
    amount: 2,
    category: 'consol',
  });
  await create(common);
  const commonRows = (
    await request('admin', '/api/costs/report?flightId=' + fid)
  ).rows;
  eq(commonRows.find((r) => r.unallocated).supplierCost, 200);
  eq(
    (
      await request(
        'admin',
        '/api/costs?period=' + period + '&state=unallocated',
      )
    ).rows.length,
    1,
  );
  // Payments preserve minor units, prevent overpayment, and reject competing stale revisions.
  const payId = costs[1].requestId,
    payBefore = await info(payId);
  const payment = {
    requestId: uuid(),
    revision: payBefore.cost.revision,
    amount: 0.4,
    reference: 'PAY-COST-1',
    memo: '은행 확인',
  };
  await request('admin', '/api/costs/' + payId + '/payments', 'POST', payment);
  await request('admin', '/api/costs/' + payId + '/payments', 'POST', payment);
  eq((await info(payId)).cost.paid, 40);
  eq((await info(payId)).payments.length, 1);
  await request(
    'admin',
    '/api/costs/' + payId + '/payments',
    'POST',
    { ...payment, amount: 0.5 },
    409,
  );
  const payCurrent = await info(payId);
  await request(
    'admin',
    '/api/costs/' + payId + '/payments',
    'POST',
    {
      ...payment,
      requestId: uuid(),
      revision: payCurrent.cost.revision,
      amount: 0.62,
    },
    409,
  );
  await request(
    'admin',
    '/api/costs/' + payId,
    'PATCH',
    {
      action: 'void',
      revision: payCurrent.cost.revision,
      reason: '지급 후 취소',
    },
    409,
  );
  async function raw(url, method, data) {
    const r = await mf.dispatchFetch('https://test.local' + url, {
      method,
      headers: {
        'oai-authenticated-user-id': users.admin,
        'oai-authenticated-user-email': 'owner@example.test',
        'content-type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    const body = await r.json();
    return { status: r.status, body };
  }
  const races = await Promise.all(
    [1, 2].map((i) =>
      raw('/api/costs/' + payId + '/payments', 'POST', {
        ...payment,
        requestId: uuid(),
        revision: payCurrent.cost.revision,
        amount: 0.61,
        reference: 'PAY-COST-RACE-' + i,
      }),
    ),
  );
  eq(
    races.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  eq((await info(payId)).cost.paid, 101);
  eq((await info(payId)).payments.length, 2);
  const paidFinance = (
      await request('admin', '/api/billing/report?period=' + period)
    ).rows.find((r) => r.currency === 'CNY'),
    initCny = initialFinance.rows.find((r) => r.currency === 'CNY');
  eq(paidFinance.supplierPaid, 101);
  eq(paidFinance.disbursed - initCny.disbursed, 101);
  eq(paidFinance.payable - initCny.payable, 0);
  // Paid entries can change allocation without changing financial cash or document balances.
  const paidNow = await info(payId),
    paidAlloc = {
      action: 'previewAllocation',
      requestId: uuid(),
      revision: paidNow.cost.revision,
      method: 'equal',
      scope: 'flight',
      orderIds: [],
      reason: '마감 물량 확정',
    };
  const pp = await request('admin', '/api/costs/' + payId, 'PATCH', paidAlloc);
  await request('admin', '/api/costs/' + payId, 'PATCH', {
    ...paidAlloc,
    action: 'allocate',
    previewToken: pp.token,
  });
  eq((await info(payId)).cost.paid, 101);
  // Unpaid cancellation frees the normalized bill line, retaining its history.
  const v = await info(common.requestId);
  await request('admin', '/api/costs/' + v.cost.id, 'PATCH', {
    action: 'void',
    revision: v.cost.revision,
    reason: '중복 입력 정정',
  });
  eq((await info(v.cost.id)).cost.status, 'void');
  eq(
    (
      await request(
        'admin',
        '/api/costs?period=' + period + '&state=unallocated',
      )
    ).rows.length,
    0,
  );
  const replacement = { ...common, requestId: uuid() };
  await create(replacement);
  // Confirmed job revenue/AP are counted once despite multiple supplier costs.
  await request('admin', '/api/orders/' + oid, 'PATCH', {
    action: 'assign',
    driverId: driver,
  });
  const invoice = async (id, partnerId, direction, currency, minor) =>
    request('admin', '/api/billing', 'POST', {
      requestId: uuid(),
      partnerId,
      direction,
      currency,
      mode: 'per_order',
      period: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
        .format(new Date((await flight()).cutoffAt))
        .slice(0, 7),
      dueDate: day,
      memo: '원가 손익 시험',
      lines: [
        {
          orderId: id,
          amount: minor / (['CNY', 'USD'].includes(currency) ? 100 : 1),
        },
      ],
    });
  await invoice(oid, merchantId, 'receivable', 'KRW', 300);
  await invoice(oid, driver, 'payable', 'KRW', 30);
  const report = (await request('admin', '/api/costs/report?flightId=' + fid))
      .rows,
    krw = report.find(
      (r) => r.merchantId === merchantId && r.currency === 'KRW',
    );
  eq(krw.revenue, 300);
  eq(krw.driverCost, 30);
  eq(krw.unbilledRevenue, 0);
  eq(krw.supplierCost, 101);
  eq(krw.orderCount, 1);
  eq(
    report
      .filter((r) => r.currency === 'USD')
      .reduce((n, r) => n + r.supplierCost, 0),
    301,
  );
  // Last approved actual weight is used, and signed invoiced adjustments are included once.
  const measured = await db
    .prepare(
      "SELECT m.orderId,b.flightId,m.afterSnapshot FROM measurement_reviews m JOIN order_flights b ON b.orderId=m.orderId WHERE m.status='approved' ORDER BY m.reviewedAt DESC,m.rowid DESC LIMIT 1",
    )
    .first();
  const md = draft('KRW', {
    flightId: measured.flightId,
    method: 'weight',
    scope: 'selected',
    orderIds: [measured.orderId],
  });
  const mp = await preview(md);
  eq(mp.allocations[0].basis, JSON.parse(measured.afterSnapshot).weight);
  const mr = (
    await request('admin', '/api/costs/report?flightId=' + measured.flightId)
  ).rows;
  const expected = (
    await db
      .prepare(
        "SELECT o.merchantId,o.currency,sum(COALESCE(l.amount,0)+COALESCE(a.amount,0)) revenue FROM orders o JOIN order_flights b ON b.orderId=o.id LEFT JOIN invoice_lines l ON l.activeKey=o.id||':receivable' LEFT JOIN (SELECT orderId,sum(amount) amount FROM weight_adjustments GROUP BY orderId) a ON a.orderId=o.id WHERE b.flightId=? AND o.status!='cancelled' GROUP BY o.merchantId,o.currency",
      )
      .bind(measured.flightId)
      .all()
  ).results;
  for (const e of expected)
    eq(
      mr.find((r) => r.merchantId === e.merchantId && r.currency === e.currency)
        .revenue,
      e.revenue,
    );
  // Selected-job preview becomes stale on an order mutation, and cannot be used for a different amount.
  const direct = draft('VND', {
      method: 'direct',
      scope: 'selected',
      orderIds: [newOrder],
    }),
    dp = await preview(direct);
  await db
    .prepare('UPDATE orders SET lastMutation=? WHERE id=?')
    .bind(uuid(), newOrder)
    .run();
  await request(
    'admin',
    '/api/costs',
    'POST',
    { ...direct, action: 'create', previewToken: dp.token },
    409,
  );
  await request(
    'admin',
    '/api/costs',
    'POST',
    { ...direct, amount: 999, action: 'create', previewToken: dp.token },
    409,
  );
  // Full ledger totals remain complete beyond the 50-row UI page size.
  const many = await Promise.all(
    Array.from({ length: 52 }, () =>
      preview(draft('VND', { method: 'unallocated', amount: 1 })),
    ),
  );
  // Preview-only calls do not persist any entries.
  eq(
    (await request('admin', '/api/costs?period=' + period + '&currency=VND'))
      .total,
    1,
  );
  eq(many.length, 52);
  for (let i = 0; i < 51; i++)
    await create(
      draft('VND', {
        method: 'unallocated',
        amount: 1,
        documentNo: 'BULK-COST',
        lineNumber: i + 1,
      }),
    );
  const page1 = await request(
      'admin',
      '/api/costs?period=' + period + '&currency=VND',
    ),
    page2 = await request(
      'admin',
      '/api/costs?period=' + period + '&currency=VND&page=1',
    );
  eq(page1.total, 52);
  eq(page1.rows.length, 50);
  eq(page2.rows.length, 2);
  eq(page1.totals[0].amount, 152);
  eq(page1.totals, page2.totals);
  // Concurrent duplicate supplier bill lines produce exactly one complete cost/run/allocation.
  const concurrent = draft('KRW', { method: 'unallocated', amount: 1 }),
    cp = await preview(concurrent);
  const cr = await Promise.all(
    [1, 2].map(() =>
      raw('/api/costs', 'POST', {
        ...concurrent,
        requestId: uuid(),
        action: 'create',
        previewToken: cp.token,
      }),
    ),
  );
  eq(
    cr.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  eq(
    (
      await db
        .prepare('SELECT count(*) n FROM cost_entries WHERE documentNo=?')
        .bind(concurrent.documentNo.toUpperCase())
        .first()
    ).n,
    1,
  );
  const ledger = (
    await db
      .prepare(
        'SELECT c.id,c.amount,sum(a.amount) allocated FROM cost_entries c JOIN cost_allocations a ON a.runId=c.allocationId GROUP BY c.id',
      )
      .all()
  ).results;
  eq(
    ledger.every((c) => c.amount === c.allocated),
    true,
  );
  await request('admin', '/api/costs?currency=EUR', 'GET', undefined, 400);
  await request('admin', '/api/costs?period=2026-99', 'GET', undefined, 400);
  await request('admin', '/api/costs?page=-1', 'GET', undefined, 400);
  await request('admin', '/api/costs/report?period=bad', 'GET', undefined, 400);
  return checks;
}
