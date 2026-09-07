import assert from 'node:assert/strict';
export async function testBilling({
  request,
  mf,
  users,
  db,
  base,
  merchant,
  other,
  driver,
  driver2,
  winner,
  orderId,
  oid2,
  chinaOrder,
}) {
  let checks = 0;
  const equal = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  };
  const uuid = () => crypto.randomUUID();
  const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Seoul',
    }).format(new Date()),
    period = today.slice(0, 7);
  const invoiceBase = {
    requestId: uuid(),
    partnerId: merchant,
    direction: 'receivable',
    currency: 'KRW',
    mode: 'per_order',
    period,
    dueDate: today,
    memo: '',
  };
  async function race(url, body, method = 'PATCH') {
    const r = await mf.dispatchFetch('https://test.local' + url, {
      method,
      headers: {
        'oai-authenticated-user-id': users.admin,
        'oai-authenticated-user-email': 'owner@example.test',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const result = await r.json();
    return { status: r.status, result };
  }
  await request(null, '/api/billing', 'GET', undefined, 401);
  await request('driver', '/api/billing', 'POST', {}, 403);
  await request('merchant', '/api/billing/report', 'GET', undefined, 403);
  await request(
    'driver',
    '/api/billing/candidates?direction=payable&currency=KRW&period=' +
      period +
      '&partnerId=' +
      driver,
    'GET',
    undefined,
    403,
  );
  await request('merchant', '/api/billing', 'PATCH', {
    partnerId: other,
    mode: 'monthly',
  });
  equal(
    (await request('merchant', '/api/billing?period=' + period)).preference,
    'monthly',
  );
  equal(
    (await request('other', '/api/billing?period=' + period)).preference,
    'per_order',
  );
  await request('driver', '/api/billing', 'PATCH', { mode: 'monthly' });
  equal(
    (await request('driver', '/api/billing?period=' + period)).preference,
    'monthly',
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    { ...invoiceBase, lines: [{ orderId, amount: 30000 }], currency: 'EUR' },
    400,
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    {
      ...invoiceBase,
      lines: [{ orderId, amount: 30000 }],
      dueDate: '2026-02-30',
    },
    400,
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    {
      ...invoiceBase,
      mode: 'monthly',
      lines: [
        { orderId, amount: 30000 },
        { orderId, amount: 30000 },
      ],
    },
    400,
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    {
      ...invoiceBase,
      lines: [
        { orderId, amount: 30000 },
        { orderId: oid2, amount: 30000 },
      ],
    },
    400,
  );
  const ar = (
    await request('admin', '/api/billing', 'POST', {
      ...invoiceBase,
      lines: [{ orderId, amount: 30000 }],
    })
  ).id;
  equal(
    (
      await request('admin', '/api/billing', 'POST', {
        ...invoiceBase,
        lines: [{ orderId, amount: 30000 }],
      })
    ).id,
    ar,
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    { ...invoiceBase, lines: [{ orderId, amount: 31000 }] },
    409,
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    { ...invoiceBase, requestId: uuid(), lines: [{ orderId, amount: 30000 }] },
    409,
  );
  await request('other', `/api/billing/${ar}`, 'GET', undefined, 403);
  await request(winner, `/api/billing/${ar}`, 'GET', undefined, 403);
  equal(
    (
      await request(
        'other',
        '/api/billing?period=' + period + '&partnerId=' + merchant,
      )
    ).totalCount,
    0,
  );
  const payment = {
    requestId: uuid(),
    amount: 10000,
    method: 'bank',
    reference: '시험 입금 1',
    memo: '부분 입금',
  };
  await request('merchant', `/api/billing/${ar}/payments`, 'POST', payment);
  await request('merchant', `/api/billing/${ar}/payments`, 'POST', payment);
  let detail = await request('merchant', `/api/billing/${ar}`);
  equal(detail.invoice.paid, 0);
  equal(detail.payments.length, 1);
  equal(detail.payments[0].status, 'pending');
  await request(
    'merchant',
    `/api/billing/${ar}/payments`,
    'PATCH',
    { paymentId: payment.requestId, approve: true },
    403,
  );
  await request(
    'admin',
    `/api/billing/${ar}`,
    'PATCH',
    { reason: '대기 중 취소' },
    409,
  );
  const confirmations = await Promise.all([
    race(`/api/billing/${ar}/payments`, {
      paymentId: payment.requestId,
      approve: true,
    }),
    race(`/api/billing/${ar}/payments`, {
      paymentId: payment.requestId,
      approve: true,
    }),
  ]);
  equal(
    confirmations.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  detail = await request('merchant', `/api/billing/${ar}`);
  equal(detail.invoice.paid, 10000);
  equal(detail.payments.filter((p) => p.status === 'confirmed').length, 1);
  await request(
    'admin',
    `/api/billing/${ar}/payments`,
    'POST',
    { ...payment, requestId: uuid(), amount: 20001 },
    409,
  );
  const second = {
    ...payment,
    requestId: uuid(),
    amount: 20000,
    reference: '잔액 입금',
  };
  await request('admin', `/api/billing/${ar}/payments`, 'POST', second);
  await request('admin', `/api/billing/${ar}/payments`, 'POST', second);
  detail = await request('merchant', `/api/billing/${ar}`);
  equal(detail.invoice.paid, 30000);
  equal(detail.payments.length, 2);
  await request(
    'admin',
    `/api/billing/${ar}`,
    'PATCH',
    { reason: '결제 완료 취소' },
    409,
  );
  const winnerId = winner === 'driver' ? driver : driver2;
  const payable = (
    await request('admin', '/api/billing', 'POST', {
      ...invoiceBase,
      requestId: uuid(),
      direction: 'payable',
      partnerId: winnerId,
      lines: [{ orderId, amount: 20000 }],
    })
  ).id;
  await request('merchant', `/api/billing/${payable}`, 'GET', undefined, 403);
  await request(winner, `/api/billing/${payable}`);
  await request(
    winner,
    `/api/billing/${payable}/payments`,
    'POST',
    { ...payment, requestId: uuid() },
    403,
  );
  await request('admin', `/api/billing/${payable}/payments`, 'POST', {
    ...payment,
    requestId: uuid(),
    amount: 15000,
    reference: '기사 지급 1',
  });
  equal((await request(winner, `/api/billing/${payable}`)).invoice.paid, 15000);
  const unpaid = (
    await request('admin', '/api/billing', 'POST', {
      ...invoiceBase,
      requestId: uuid(),
      lines: [{ orderId: oid2, amount: 12000 }],
    })
  ).id;
  await request(
    'admin',
    `/api/orders/${oid2}`,
    'PATCH',
    { action: 'cancel', reason: '청구 후 취소' },
    409,
  );
  const rejectedPayment = { ...payment, requestId: uuid(), amount: 12000 };
  await request(
    'merchant',
    `/api/billing/${unpaid}/payments`,
    'POST',
    rejectedPayment,
  );
  await request('admin', `/api/billing/${unpaid}/payments`, 'PATCH', {
    paymentId: rejectedPayment.requestId,
    approve: false,
    reason: '입금 확인되지 않음',
  });
  await request('admin', `/api/billing/${unpaid}`, 'PATCH', {
    reason: '요금 정정',
  });
  equal(
    (await request('merchant', `/api/billing/${unpaid}`)).invoice.status,
    'void',
  );
  const newInvoice = (
    await request('admin', '/api/billing', 'POST', {
      ...invoiceBase,
      requestId: uuid(),
      lines: [{ orderId: oid2, amount: 13000 }],
    })
  ).id;
  equal(
    (await request('merchant', `/api/billing/${newInvoice}`)).invoice.total,
    13000,
  );
  const usdOrders = [];
  for (const fee of [19.9, 20.1])
    usdOrders.push(
      (
        await request('merchant', '/api/orders', 'POST', {
          ...base,
          requestId: uuid(),
          currency: 'USD',
          fee,
        })
      ).id,
    );
  equal(
    (await request('merchant', `/api/orders/${usdOrders[0]}`)).order.fee,
    1990,
  );
  const vndOrder = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
      currency: 'VND',
      fee: 25000000,
    })
  ).id;
  equal(
    (await request('merchant', `/api/orders/${vndOrder}`)).order.fee,
    25000000,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...base, requestId: uuid(), currency: 'VND', fee: 100.5 },
    400,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...base, requestId: uuid(), currency: 'USD', fee: 1.001 },
    400,
  );
  await request(
    'admin',
    '/api/billing',
    'POST',
    {
      ...invoiceBase,
      requestId: uuid(),
      mode: 'monthly',
      currency: 'USD',
      lines: [
        { orderId: usdOrders[0], amount: 19.9 },
        { orderId: vndOrder, amount: 20.1 },
      ],
    },
    400,
  );
  const monthly = (
    await request('admin', '/api/billing', 'POST', {
      ...invoiceBase,
      requestId: uuid(),
      currency: 'USD',
      mode: 'monthly',
      lines: [
        { orderId: usdOrders[0], amount: 19.9 },
        { orderId: usdOrders[1], amount: 20.1 },
      ],
    })
  ).id;
  equal(
    (await request('merchant', `/api/billing/${monthly}`)).invoice.total,
    4000,
  );
  await request('admin', '/api/billing', 'POST', {
    ...invoiceBase,
    requestId: uuid(),
    currency: 'VND',
    lines: [{ orderId: vndOrder, amount: 25000000 }],
  });
  await request('admin', '/api/billing', 'POST', {
    ...invoiceBase,
    requestId: uuid(),
    currency: 'CNY',
    lines: [{ orderId: chinaOrder, amount: 19.9 }],
  });
  const filtered = await request(
    'merchant',
    '/api/billing?period=' + period + '&mode=monthly',
  );
  equal(filtered.totalCount, 1);
  equal(filtered.invoices[0].id, monthly);
  const report = await request('admin', '/api/billing/report?period=' + period),
    krw = report.rows.find((r) => r.currency === 'KRW');
  equal(
    {
      revenue: krw.revenue,
      purchase: krw.purchase,
      collected: krw.collected,
      disbursed: krw.disbursed,
      receivable: krw.receivable,
      payable: krw.payable,
    },
    {
      revenue: 43000,
      purchase: 20000,
      collected: 30000,
      disbursed: 15000,
      receivable: 13000,
      payable: 5000,
    },
  );
  equal(report.rows.find((r) => r.currency === 'USD').revenue, 4000);
  equal(report.rows.find((r) => r.currency === 'VND').revenue, 25000000);
  equal(report.rows.find((r) => r.currency === 'CNY').revenue, 1990);
  const emptyMonth = await request(
    'admin',
    '/api/billing/report?period=2020-01',
  );
  equal(emptyMonth.rows.find((r) => r.currency === 'KRW').revenue, 0);
  equal(emptyMonth.rows.find((r) => r.currency === 'KRW').receivable, 13000);
  // Explicit UTC/Korean month boundary: Feb 28 15:00 UTC belongs to March, independent of machine timezone.
  await db
    .prepare('UPDATE payments SET confirmedAt=? WHERE id=?')
    .bind('2026-02-28T15:00:00.000Z', second.requestId)
    .run();
  const march = await request('admin', '/api/billing/report?period=2026-03');
  equal(march.rows.find((r) => r.currency === 'KRW').collected, 20000);
  const feb = await request('admin', '/api/billing/report?period=2026-02');
  equal(feb.rows.find((r) => r.currency === 'KRW').collected, 0);
  return checks;
}
