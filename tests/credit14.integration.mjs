import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
export async function testCredit14({ request, mf, db, base, hub }) {
  let checks = 0;
  const eq = (a, b) => {
      assert.deepEqual(a, b);
      checks++;
    },
    uuid = () => crypto.randomUUID(),
    who = 'credit14-merchant';
  const merchant = (
    await request('admin', '/api/directory/partners', 'POST', {
      kind: 'merchant',
      name: '외상 시험 화주',
      phone: '13800000000',
      address: '광저우',
      hubId: hub,
      capacity: 100,
      available: true,
      active: true,
      vehicle: '',
    })
  ).id;
  const invite = await request('admin', '/api/invites', 'POST', {
    partnerId: merchant,
  });
  await request(who, '/api/invites', 'POST', {
    action: 'accept',
    token: invite.token,
  });
  const overview = () => request(who, '/api/credit'),
    usd = async () =>
      (await overview()).balances.find((b) => b.currency === 'USD');
  eq((await usd()).exposure, 0);
  eq((await usd()).account, null);
  await request(
    'driver',
    '/api/credit?merchantId=' + merchant,
    'GET',
    undefined,
    403,
  );
  await request(
    'staff12-warehouse',
    '/api/credit?merchantId=' + merchant,
    'GET',
    undefined,
    403,
  );
  eq(
    (await request('other', '/api/credit?merchantId=' + merchant))
      .merchantId === merchant,
    false,
  );
  const policy = {
    merchantId: merchant,
    currency: 'USD',
    limit: 10,
    dueDays: 14,
    timezone: 'Asia/Shanghai',
    enabled: true,
    blockOverdue: false,
    reason: '거래처 한도 합의',
    revision: '',
  };
  await request(who, '/api/credit', 'POST', policy, 403);
  await request('staff12-reception', '/api/credit', 'POST', policy, 403);
  await request('staff12-accounting', '/api/credit', 'POST', policy);
  eq((await usd()).account.limitMinor, 1000);
  await request(
    'staff12-accounting',
    '/api/credit',
    'POST',
    { ...policy, limit: 20 },
    409,
  );
  const order = () => ({
    ...base,
    requestId: uuid(),
    merchantId: merchant,
    boxes: 1,
    weight: 1,
    items: 'CREDIT14',
    currency: 'USD',
    fee: 6,
    saveCustomer: false,
  });
  const a = order(),
    b = order();
  const raced = await Promise.all(
    [a, b].map((body) =>
      mf
        .dispatchFetch('https://test.local/api/orders', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'oai-authenticated-user-id': who,
            'oai-authenticated-user-email': who + '@example.test',
          },
          body: JSON.stringify(body),
        })
        .then(async (r) => ({ status: r.status, body: await r.json() })),
    ),
  );
  eq(raced.map((r) => r.status).sort(), [200, 409]);
  eq((await usd()).exposure, 600);
  const accepted = raced[0].status === 200 ? a : b,
    held = raced[0].status === 409 ? a : b;
  let queue = (await overview()).requests;
  eq(queue.length, 1);
  eq(queue[0].id, held.requestId);
  eq(queue[0].status, 'pending');
  eq(queue[0].payload, undefined);
  await request(who, '/api/orders', 'POST', held, 409);
  eq((await overview()).requests.length, 1);
  await request(who, '/api/orders', 'POST', { ...held, fee: 1 }, 409);
  eq(
    await db
      .prepare('SELECT id FROM orders WHERE id=?')
      .bind(held.requestId)
      .first(),
    null,
  );
  const rp = '/api/credit/requests/' + held.requestId;
  await request(who, rp, 'POST', { action: 'approve', note: '자가 승인' }, 403);
  await request('other', rp, 'POST', { action: 'submit' }, 403);
  await request(
    'staff12-accounting',
    rp,
    'POST',
    { action: 'approve', note: '담당자 직접 승인' },
    403,
  );
  await request('admin', rp, 'POST', {
    action: 'approve',
    note: '한 건 한시 접수 승인',
    hours: 24,
  });
  await request('admin', rp, 'POST', {
    action: 'approve',
    note: '한 건 한시 접수 승인',
    hours: 24,
  });
  const approved = (await overview()).requests[0];
  eq(approved.status, 'approved');
  await db
    .prepare(
      "UPDATE credit_requests SET expiresAt='2000-01-01T00:00:00.000Z' WHERE id=?",
    )
    .bind(held.requestId)
    .run();
  await request(who, rp, 'POST', { action: 'submit' }, 409);
  await request(who, '/api/orders', 'POST', held, 409);
  await db
    .prepare('UPDATE credit_requests SET expiresAt=? WHERE id=?')
    .bind(approved.expiresAt, held.requestId)
    .run();
  await request(who, rp, 'POST', { action: 'submit' });
  await request(who, rp, 'POST', { action: 'submit' });
  eq((await usd()).exposure, 1200);
  eq((await overview()).requests[0].status, 'used');
  await request(who, '/api/orders', 'POST', {
    ...order(),
    currency: 'KRW',
    fee: 1000,
  });
  eq((await usd()).exposure, 1200);
  const terms = await request(
    who,
    '/api/credit/terms?currency=USD&merchantId=wrong',
  );
  eq(terms.account.merchantId, merchant);
  const day = (n) =>
      new Date(Date.now() + n * 86400000).toISOString().slice(0, 10),
    period = day(0).slice(0, 7);
  const invoice = {
    requestId: uuid(),
    partnerId: merchant,
    currency: 'USD',
    direction: 'receivable',
    mode: 'per_order',
    period,
    dueDate: day(30),
    lines: [{ orderId: accepted.requestId, amount: 6 }],
    memo: '외상 중복집계 시험',
  };
  await request('admin', '/api/billing', 'POST', invoice, 409);
  const iid = (
    await request('admin', '/api/billing', 'POST', {
      ...invoice,
      dueDate: day(-40),
    })
  ).id;
  let balance = await usd();
  eq(balance.unbilled, 600);
  eq(balance.invoiced, 600);
  eq(balance.exposure, 1200);
  eq(balance.days60, 600);
  eq(balance.overdue, 600);
  await request('staff12-accounting', '/api/credit', 'POST', {
    ...policy,
    limit: 100,
    blockOverdue: true,
    revision: balance.account.revision,
  });
  const overdueOrder = { ...order(), fee: 1 };
  await request(who, '/api/orders', 'POST', overdueOrder, 409);
  eq((await usd()).exposure, 1200);
  const paymentId = uuid();
  await request(who, '/api/billing/' + iid + '/payments', 'POST', {
    requestId: paymentId,
    amount: 6,
    method: 'bank',
    reference: 'CREDIT14-PAID',
    memo: '실제 시험 입금 확인',
  });
  eq((await usd()).invoiced, 600);
  await request('admin', '/api/billing/' + iid + '/payments', 'PATCH', {
    paymentId,
    approve: true,
  });
  balance = await usd();
  eq(balance.invoiced, 0);
  eq(balance.overdue, 0);
  eq(balance.exposure, 600);
  await request(who, '/api/orders', 'POST', overdueOrder);
  eq((await usd()).exposure, 700);
  eq(
    (await overview()).requests.find((r) => r.id === overdueOrder.requestId)
      .status,
    'used',
  );
  // Terms changes do not rewrite a posted invoice's historical due date.
  await request('admin', '/api/credit', 'POST', {
    ...policy,
    limit: 0,
    enabled: false,
    dueDays: 1,
    revision: (await usd()).account.revision,
  });
  eq((await request('admin', '/api/billing/' + iid)).invoice.dueDate, day(-40));
  await request(who, '/api/orders', 'POST', { ...order(), fee: 200 });
  eq((await usd()).exposure, 20700);
  // File intake uses the same live gate; a batch cannot reserve beyond its currency limit.
  const utc = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const fid = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'CRD141',
      airline: '외상시험',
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
  const f = (await request('admin', '/api/flights?q=CRD141')).flights[0];
  await request('admin', `/api/flights/${fid}/rates`, 'POST', {
    flightRevision: f.revision,
    revision: '',
    currency: 'CNY',
    merchantUnit: 'kg',
    merchantRate: 1,
    driverUnit: 'box',
    driverRate: 0,
  });
  const cnyPolicy = { ...policy, currency: 'CNY', limit: 2, revision: '' };
  await request('admin', '/api/credit', 'POST', cnyPolicy);
  const template = await mf.dispatchFetch(
    'https://test.local/api/bulk-orders/template',
    {
      headers: {
        'oai-authenticated-user-id': who,
        'oai-authenticated-user-email': who + '@example.test',
      },
    },
  );
  eq(template.status, 200);
  const wb = XLSX.read(new Uint8Array(await template.arrayBuffer()), {
      type: 'array',
    }),
    columns = XLSX.utils.sheet_to_json(wb.Sheets['오더'], { header: 1 })[0];
  wb.Sheets['오더'] = XLSX.utils.aoa_to_sheet([
    columns,
    ...[1, 2, 3].map((n) => [
      'CRD14-' + n,
      '收货人',
      '13800000000',
      '广州地址',
      '서울 공장',
      '01000000000',
      '货物',
      1,
      1,
      'CNY',
      utc(-1),
      '外欠限额测试',
      '',
    ]),
  ]);
  const form = new FormData();
  form.append(
    'file',
    new File(
      [XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true })],
      'credit-orders.xlsx',
      {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    ),
  );
  form.append('flightId', fid);
  form.append('requestId', uuid());
  const batch = (await request(who, '/api/bulk-orders', 'POST', form)).id,
    url = '/api/bulk-orders/' + batch,
    preview = await request(who, url);
  eq(
    preview.rows.every((r) => r.status === 'valid'),
    true,
  );
  await request(who, url, 'POST', { rowIds: preview.rows.map((r) => r.id) });
  let imported = await request(who, url);
  eq(imported.rows.filter((r) => r.status === 'done').length, 2);
  eq(imported.rows.filter((r) => r.status === 'failed').length, 1);
  eq(
    (await overview()).balances.find((r) => r.currency === 'CNY').exposure,
    200,
  );
  eq(
    (
      await db
        .prepare('SELECT count(*) n FROM bulk_keys WHERE merchantId=?')
        .bind(merchant)
        .first()
    ).n,
    2,
  );
  const cny = (await overview()).balances.find((r) => r.currency === 'CNY');
  await request('admin', '/api/credit', 'POST', {
    ...cnyPolicy,
    limit: 3,
    revision: cny.account.revision,
  });
  await request(who, url, 'POST', {
    rowIds: imported.rows.filter((r) => r.status === 'failed').map((r) => r.id),
  });
  imported = await request(who, url);
  eq(
    imported.rows.every((r) => r.status === 'done'),
    true,
  );
  eq(
    (await overview()).balances.find((r) => r.currency === 'CNY').exposure,
    300,
  );
  return checks;
}
