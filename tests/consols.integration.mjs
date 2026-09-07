import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
export async function testConsols({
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
    },
    uuid = () => crypto.randomUUID(),
    utc = (h) =>
      new Date(
        Math.floor((Date.now() + h * 3600000) / 60000) * 60000,
      ).toISOString();
  const day = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Seoul',
    }).format(new Date()),
    merchantId = (await request('merchant', '/api/workspace')).member.partnerId;
  const nextMonth = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 5, 3),
  ).toISOString();
  async function flight(code, departureAt, extra = {}) {
    return (
      await request('admin', '/api/flights', 'POST', {
        requestId: uuid(),
        code,
        airline: '콘솔 시험',
        origin: 'CAN',
        destination: 'ICN',
        departureAt,
        cutoffAt: new Date(Date.parse(departureAt) - 2 * 3600000).toISOString(),
        arrivalAt: new Date(
          Date.parse(departureAt) + 2 * 3600000,
        ).toISOString(),
        timezone: 'Asia/Shanghai',
        hubId: hub,
        status: 'open',
        note: '',
        ...extra,
      })
    ).id;
  }
  const fid = await flight('CONS401', utc(8)),
    target = await flight('CONS402', nextMonth),
    target2 = await flight(
      'CONS403',
      new Date(Date.parse(nextMonth) + 86400000).toISOString(),
    ),
    wrong = await flight('CONS404', nextMonth, { destination: 'HAN' });
  const flightInfo = async (id) =>
    (await request('admin', '/api/flights?q=CONS')).flights.find(
      (f) => f.id === id,
    );
  const period = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
    .format(new Date((await flightInfo(fid)).cutoffAt))
    .slice(0, 7);
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    const cents = ['USD', 'CNY'].includes(currency) ? 100 : 1;
    await request('admin', '/api/flights/' + fid + '/rates', 'POST', {
      flightRevision: (await flightInfo(fid)).revision,
      currency,
      merchantUnit: 'kg',
      merchantRate: 100 / cents,
      driverUnit: 'kg',
      driverRate: 10 / cents,
    });
  }
  const make = async (currency = 'KRW', who = 'merchant') => {
    const f = await flightInfo(fid),
      r = f.rates.find((r) => r.currency === currency);
    return (
      await request(who, '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        flightId: fid,
        flightRevision: f.revision,
        rateRevision: r.revision,
        currency,
        weight: 3,
        boxes: 1,
        deadline: f.cutoffAt,
        saveCustomer: false,
        quotedAmount: 300,
      })
    ).id;
  };
  const jobs = {};
  for (const currency of ['KRW', 'CNY', 'USD', 'VND'])
    jobs[currency] = await make(currency);
  const spare = await make(),
    other = await make('KRW', 'other'),
    racer = await make(),
    deliveryOrder = await make();
  const groupBody = {
    requestId: uuid(),
    flightId: fid,
    number: 'CON-GROUP-A',
    provider: '시험 콘솔사',
    note: '인천행 편성',
  };
  for (const who of ['merchant', 'driver', null]) {
    const status = who ? 403 : 401;
    for (const path of [
      '/api/consols',
      '/api/consols/candidates?flightId=' + fid,
      '/api/rollovers',
      '/api/rollovers/targets?sourceFlightId=' + fid,
    ])
      await request(who, path, 'GET', undefined, status);
    await request(who, '/api/consols', 'POST', groupBody, status);
    await request(who, '/api/rollovers', 'POST', {}, status);
  }
  const gid = (await request('admin', '/api/consols', 'POST', groupBody)).id;
  await request('admin', '/api/consols', 'POST', groupBody);
  await request(
    'admin',
    '/api/consols',
    'POST',
    { ...groupBody, provider: '다른 업체' },
    409,
  );
  await request(
    'admin',
    '/api/consols',
    'POST',
    { ...groupBody, requestId: uuid(), number: 'con-group-a' },
    409,
  );
  const g2 = (
    await request('admin', '/api/consols', 'POST', {
      ...groupBody,
      requestId: uuid(),
      number: 'CON-GROUP-B',
    })
  ).id;
  const info = (id) => request('admin', '/api/consols/' + id);
  async function action(id, act, extra = {}, expected = 200) {
    return request(
      'admin',
      '/api/consols/' + id,
      'PATCH',
      {
        requestId: uuid(),
        revision: (await info(id)).consol.revision,
        action: act,
        reason: '시험 ' + act,
        ...extra,
      },
      expected,
    );
  }
  for (const who of ['merchant', 'driver']) {
    await request(who, '/api/consols/' + gid, 'GET', undefined, 403);
    await request(who, '/api/consols/' + gid, 'PATCH', { action: 'void' }, 403);
  }
  const add = {
    requestId: uuid(),
    revision: (await info(gid)).consol.revision,
    action: 'add',
    reason: '일괄 편성',
    orderIds: [jobs.KRW, jobs.USD],
  };
  await request('admin', '/api/consols/' + gid, 'PATCH', add);
  await request('admin', '/api/consols/' + gid, 'PATCH', add);
  eq((await info(gid)).items.filter((i) => i.activeKey).length, 2);
  eq((await info(gid)).events.length, 2);
  await action(g2, 'add', { orderIds: [jobs.KRW] }, 409);
  await request(
    'merchant',
    '/api/orders/' + jobs.KRW,
    'PATCH',
    { action: 'cancel', reason: '편성 중 취소' },
    409,
  );
  await action(gid, 'seal', {}, 409);
  await action(gid, 'add', { orderIds: [spare] });
  await action(gid, 'remove', { orderIds: [spare] });
  eq((await info(gid)).items.find((i) => i.orderId === spare).activeKey, null);
  // A house can join only one active consol, including competing updates to different groups.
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
    return { status: r.status, data: await r.json() };
  }
  const g3 = (
    await request('admin', '/api/consols', 'POST', {
      ...groupBody,
      requestId: uuid(),
      number: 'CON-GROUP-C',
    })
  ).id;
  const a2 = {
      requestId: uuid(),
      revision: (await info(g2)).consol.revision,
      action: 'add',
      orderIds: [other],
      reason: '동시 편성',
    },
    a3 = {
      ...a2,
      requestId: uuid(),
      revision: (await info(g3)).consol.revision,
    };
  const groups = await Promise.all([
    raw('/api/consols/' + g2, 'PATCH', a2),
    raw('/api/consols/' + g3, 'PATCH', a3),
  ]);
  eq(
    groups.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  eq(
    (
      await db
        .prepare('SELECT count(*) n FROM consol_items WHERE activeKey=?')
        .bind(other)
        .first()
    ).n,
    1,
  );
  async function receive(oid) {
    await request('admin', '/api/orders/' + oid, 'PATCH', {
      action: 'assign',
      driverId: driver,
    });
    const o = (await request('driver', '/api/orders/' + oid)).order;
    await request('driver', '/api/scan', 'POST', {
      code: 'DBM:' + o.qrToken + ':1',
      stage: 'pickup',
    });
    await request('driver', '/api/orders/' + oid, 'PATCH', {
      action: 'arrive',
    });
    await request('admin', '/api/scan', 'POST', {
      code: 'DBM:' + o.qrToken + ':1',
      stage: 'receive',
      hubId: hub,
    });
    return o;
  }
  const original = {};
  for (const currency of Object.keys(jobs)) {
    await receive(jobs[currency]);
    original[currency] = await db
      .prepare('SELECT * FROM order_flights WHERE orderId=?')
      .bind(jobs[currency])
      .first();
  }
  await receive(deliveryOrder);
  await request(
    'admin',
    '/api/tracking/' + deliveryOrder + '/delivery',
    'POST',
    { driverId: driver, revision: '' },
  );
  async function template(oid) {
    const r = await mf.dispatchFetch(
      'https://test.local/api/orders/' + oid + '/packing/template',
      {
        headers: {
          'oai-authenticated-user-id': users.admin,
          'oai-authenticated-user-email': 'owner@example.test',
        },
      },
    );
    eq(r.status, 200);
    return XLSX.read(new Uint8Array(await r.arrayBuffer()), { type: 'array' });
  }
  const packingBytes = {};
  for (const oid of [jobs.KRW, jobs.USD]) {
    const wb = await template(oid),
      bh = XLSX.utils.sheet_to_json(wb.Sheets['박스'], { header: 1 })[0],
      ih = XLSX.utils.sheet_to_json(wb.Sheets['품목'], { header: 1 })[0];
    wb.Sheets['박스'] = XLSX.utils.aoa_to_sheet([bh, [1, 3, 2, 20, 10, 10]]);
    wb.Sheets['품목'] = XLSX.utils.aoa_to_sheet([
      ih,
      [1, 'SKU-C', '의류', 2, 'PCS', 'CN', '610910', 'Cotton', '시험', ''],
    ]);
    packingBytes[oid] = new Uint8Array(
      XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }),
    );
  }
  async function upload(oid, expected = 200) {
    const form = new FormData();
    form.append(
      'file',
      new File([packingBytes[oid]], 'packing.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    form.append('mode', 'save');
    form.append('requestId', uuid());
    form.append(
      'revision',
      (await request('admin', '/api/orders/' + oid + '/packing')).current?.id ||
        '',
    );
    form.append('reason', '편성 패킹');
    return request(
      'admin',
      '/api/orders/' + oid + '/packing',
      'POST',
      form,
      expected,
    );
  }
  await upload(jobs.KRW);
  await upload(jobs.USD);
  await action(gid, 'seal');
  eq((await info(gid)).consol.status, 'sealed');
  eq(
    (await info(gid)).items
      .filter((i) => i.activeKey)
      .every((i) => !!i.packingRevision),
    true,
  );
  await upload(jobs.KRW, 409);
  const cp = {
    scope: 'selected',
    flightId: fid,
    consolId: gid,
    consolRevision: (await info(gid)).consol.revision,
    orderIds: [jobs.KRW, jobs.USD],
  };
  const packingPreview = await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    cp,
  );
  eq(packingPreview.canExport, true);
  const packingExport = (
    await request('admin', '/api/packing-exports', 'POST', {
      ...packingPreview.selection,
      requestId: uuid(),
      flightRevision: packingPreview.flightRevision,
      rows: packingPreview.rows,
    })
  ).id;
  const packResponse = await mf.dispatchFetch(
    'https://test.local/api/packing-exports/' + packingExport,
    {
      headers: {
        'oai-authenticated-user-id': users.admin,
        'oai-authenticated-user-email': 'owner@example.test',
      },
    },
  );
  eq(packResponse.status, 200);
  await packResponse.arrayBuffer();
  const moveBody = (ids = [jobs.KRW], to = target) => ({
    requestId: uuid(),
    sourceFlightId: fid,
    targetFlightId: to,
    orderIds: ids,
    reason: '공간 부족으로 다음 항편 이월',
    offloadConfirmed: true,
  });
  const preview = (p) =>
    request('admin', '/api/rollovers', 'POST', { ...p, action: 'preview' });
  await action(gid, 'load');
  await request(
    'admin',
    '/api/rollovers',
    'POST',
    { ...moveBody(), action: 'preview' },
    409,
  );
  await action(gid, 'offload', { offloadConfirmed: false }, 400);
  await action(gid, 'offload', { offloadConfirmed: true });
  await action(gid, 'seal');
  await request('admin', '/api/packing-exports/preview', 'POST', cp, 409);
  // Freeze invoices and supplier bills before moving; no price or currency is rewritten.
  const supplier = (
    await request('admin', '/api/costs/suppliers', 'POST', {
      requestId: uuid(),
      name: '이월 원가 공급처',
      kind: 'air',
      contact: '',
      note: '',
      active: true,
    })
  ).id;
  const costIds = {},
    invoiceIds = {},
    invoiceSnapshots = {};
  for (const [currency, oid] of Object.entries(jobs)) {
    const cents = ['USD', 'CNY'].includes(currency) ? 100 : 1;
    const inv = await request('merchant', '/api/settlements', 'POST', {
      requestId: uuid(),
      currency,
      period,
      mode: 'per_order',
      dueDate: day,
      orderIds: [oid],
    });
    invoiceIds[currency] = inv.id;
    invoiceSnapshots[currency] = await db
      .prepare('SELECT * FROM invoices WHERE id=?')
      .bind(inv.id)
      .first();
    const d = {
      supplierId: supplier,
      flightId: fid,
      category: 'air',
      currency,
      amount: 101 / cents,
      documentNo: 'MOVE-' + currency,
      lineNumber: 1,
      period,
      dueDate: day,
      note: '원가 보존',
      method: 'direct',
      scope: 'selected',
      orderIds: [oid],
      requestId: uuid(),
    };
    const p = await request('admin', '/api/costs', 'POST', {
      ...d,
      action: 'preview',
    });
    costIds[currency] = (
      await request('admin', '/api/costs', 'POST', {
        ...d,
        action: 'create',
        previewToken: p.token,
      })
    ).id;
  }
  const financeBefore = await request(
    'admin',
    '/api/billing/report?period=' + period,
  );
  const costBefore = await request('admin', '/api/costs/' + costIds.KRW);
  const originalOrder = (await request('merchant', '/api/orders/' + jobs.KRW))
    .order;
  const targetMaster = async (fid, number, stage = 'registered') => {
    const f = await flightInfo(fid),
      prior = await request('admin', '/api/flights/' + fid + '/master');
    return request('admin', '/api/flights/' + fid + '/master', 'POST', {
      flightRevision: f.revision,
      revision: prior.master?.revision || '',
      masterNumber: number,
      trackingUrl: '',
      stage,
      occurredAt: utc(-0.1),
      location: 'CAN',
      note: '시험 마스터',
    });
  };
  await targetMaster(target, '555-TARGET-402');
  await targetMaster(fid, '555-SOURCE-401', 'departed');
  // Incorrect routes, missing ground confirmation, delivery assignments, and reused IDs are rejected.
  for (const p of [
    { ...moveBody(), offloadConfirmed: false },
    { ...moveBody(), orderIds: [] },
    { ...moveBody(), targetFlightId: fid },
  ])
    await request(
      'admin',
      '/api/rollovers',
      'POST',
      { ...p, action: 'preview' },
      400,
    );
  await request(
    'admin',
    '/api/rollovers',
    'POST',
    { ...moveBody([jobs.KRW], wrong), action: 'preview' },
    409,
  );
  await request(
    'admin',
    '/api/rollovers',
    'POST',
    { ...moveBody([deliveryOrder]), action: 'preview' },
    409,
  );
  const targets = await request(
    'admin',
    '/api/rollovers/targets?sourceFlightId=' + fid,
  );
  eq(
    targets.rows.some((f) => f.id === target),
    true,
  );
  eq(
    targets.rows.some((f) => f.id === wrong),
    false,
  );
  const mp = moveBody(),
    p = await preview(mp);
  eq(p.sourceMaster, '555-SOURCE-401');
  eq(p.targetMaster, '555-TARGET-402');
  eq(p.costs[0].amount, 101);
  eq(p.invoiceCount, 1);
  await request(
    'admin',
    '/api/rollovers',
    'POST',
    { ...mp, action: 'move', previewToken: 'forged' },
    409,
  );
  await request('admin', '/api/rollovers', 'POST', {
    ...mp,
    action: 'move',
    previewToken: p.token,
  });
  await request('admin', '/api/rollovers', 'POST', {
    ...mp,
    action: 'move',
    previewToken: p.token,
  });
  await request(
    'admin',
    '/api/rollovers',
    'POST',
    { ...mp, reason: 'changed', action: 'move', previewToken: p.token },
    409,
  );
  const moved = (await request('merchant', '/api/orders/' + jobs.KRW)).order;
  eq(moved.flight.id, target);
  eq(moved.flight.code, 'CONS402');
  eq(moved.flight.bookedCode, 'CONS401');
  eq(moved.flight.moved, true);
  eq(moved.qrToken, originalOrder.qrToken);
  eq(moved.deadline, (await flightInfo(target)).cutoffAt);
  eq(moved.fee, originalOrder.fee);
  eq(
    await db
      .prepare('SELECT * FROM order_flights WHERE orderId=?')
      .bind(jobs.KRW)
      .first(),
    original.KRW,
  );
  eq((await info(gid)).consol.status, 'draft');
  eq(
    (await info(gid)).items.filter((i) => i.activeKey).map((i) => i.orderId),
    [jobs.USD],
  );
  const hist = await request(
    'merchant',
    '/api/orders/' + jobs.KRW + '/route-history',
  );
  eq(hist.rows.length, 1);
  eq(hist.rows[0].sourceCode, 'CONS401');
  eq(hist.rows[0].targetCode, 'CONS402');
  await request(
    'other',
    '/api/orders/' + jobs.KRW + '/route-history',
    'GET',
    undefined,
    403,
  );
  eq(
    (await request('driver', '/api/orders/' + jobs.KRW + '/route-history')).rows
      .length,
    1,
  );
  eq(
    (await request('merchant', '/api/tracking/' + jobs.KRW)).master
      .masterNumber,
    '555-TARGET-402',
  );
  eq(
    (await request('merchant', '/api/tracking/' + jobs.KRW)).timeline.some(
      (e) => e.label === '항편 이월',
    ),
    true,
  );
  const guest = await request(
    null,
    '/api/guest-tracking',
    'POST',
    {
      token: moved.qrToken,
      last4: base.customerPhone.replace(/\D/g, '').slice(-4),
    },
    200,
    { 'cf-connecting-ip': '192.0.2.240' },
  );
  eq(guest.flight, 'CONS402');
  eq(guest.master, '555-TARGET-402');
  eq(
    guest.timeline.some((e) => e.label.includes('항편 이월')),
    true,
  );
  eq(
    (await request('admin', '/api/packing?flightId=' + target)).orders.some(
      (o) => o.id === jobs.KRW,
    ),
    true,
  );
  eq(await request('admin', '/api/costs/' + costIds.KRW), costBefore);
  eq(
    await request('admin', '/api/billing/report?period=' + period),
    financeBefore,
  );
  const profit = (
    await request('admin', '/api/costs/report?flightId=' + target)
  ).rows.find((r) => r.currency === 'KRW' && r.merchantId === merchantId);
  eq(profit.revenue, 300);
  eq(profit.supplierCost, 101);
  eq(profit.carriedCost, 101);
  eq(
    (await request('admin', '/api/costs/report?flightId=' + fid)).rows
      .filter((r) => r.currency === 'KRW')
      .reduce((s, r) => s + r.supplierCost, 0),
    0,
  );
  const settle = await request(
    'merchant',
    '/api/settlements?currency=KRW&period=' + period,
  );
  eq(
    settle.lines.find((l) => l.orderId === jobs.KRW).deadline,
    originalOrder.deadline,
  );
  eq(
    settle.lines.find((l) => l.orderId === jobs.KRW).calculation.flightId,
    fid,
  );
  // Remaining houses may follow later, and original pricing remains frozen for all four currencies.
  const remaining = moveBody([jobs.CNY, jobs.USD, jobs.VND]),
    rp = await preview(remaining);
  await request('admin', '/api/rollovers', 'POST', {
    ...remaining,
    action: 'move',
    previewToken: rp.token,
  });
  for (const currency of Object.keys(jobs)) {
    eq(
      await db
        .prepare('SELECT * FROM order_flights WHERE orderId=?')
        .bind(jobs[currency])
        .first(),
      original[currency],
    );
    eq(
      await db
        .prepare('SELECT * FROM invoices WHERE id=?')
        .bind(invoiceIds[currency])
        .first(),
      invoiceSnapshots[currency],
    );
    eq(
      (await request('admin', '/api/costs/' + costIds[currency])).cost.flightId,
      fid,
    );
  }
  // A pending order retains its original billing month but adopts its new operational cutoff.
  const pending = moveBody([spare]),
    pendingPreview = await preview(pending);
  await request('admin', '/api/rollovers', 'POST', {
    ...pending,
    action: 'move',
    previewToken: pendingPreview.token,
  });
  eq(
    (
      await request(
        'admin',
        '/api/billing/candidates?direction=receivable&partnerId=' +
          merchantId +
          '&currency=KRW&period=' +
          period,
      )
    ).orders.some((o) => o.id === spare),
    true,
  );
  // Concurrent target selections cannot put the same order on two flights.
  const r1 = moveBody([racer]),
    r2 = moveBody([racer], target2),
    pr1 = await preview(r1),
    pr2 = await preview(r2);
  const rr = await Promise.all([
    raw('/api/rollovers', 'POST', {
      ...r1,
      action: 'move',
      previewToken: pr1.token,
    }),
    raw('/api/rollovers', 'POST', {
      ...r2,
      action: 'move',
      previewToken: pr2.token,
    }),
  ]);
  eq(
    rr.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  eq(
    (
      await db
        .prepare('SELECT count(*) n FROM route_change_items WHERE orderId=?')
        .bind(racer)
        .first()
    ).n,
    1,
  );
  const newGroup = (
    await request('admin', '/api/consols', 'POST', {
      requestId: uuid(),
      flightId: target,
      number: 'NEW-CONS-402',
      provider: '새 콘솔',
      note: '',
    })
  ).id;
  await action(newGroup, 'add', { orderIds: [jobs.KRW] });
  await action(newGroup, 'seal');
  // Target changes after preview invalidate the move; loading also invalidates it.
  await action(newGroup, 'reopen');
  const onward = { ...moveBody([jobs.KRW], target2), sourceFlightId: target },
    onwardPreview = await preview(onward);
  await action(newGroup, 'seal');
  await action(newGroup, 'load');
  await request(
    'admin',
    '/api/rollovers',
    'POST',
    { ...onward, action: 'move', previewToken: onwardPreview.token },
    409,
  );
  await action(newGroup, 'offload', { offloadConfirmed: true });
  const again = await preview(onward);
  await request('admin', '/api/rollovers', 'POST', {
    ...onward,
    action: 'move',
    previewToken: again.token,
  });
  eq(
    (await request('merchant', '/api/orders/' + jobs.KRW + '/route-history'))
      .rows.length,
    2,
  );
  eq(
    (
      await db
        .prepare('SELECT billingDeadline FROM order_routes WHERE orderId=?')
        .bind(jobs.KRW)
        .first()
    ).billingDeadline,
    originalOrder.deadline,
  );
  eq(
    (await request('admin', '/api/costs/report?flightId=' + target2)).rows.find(
      (r) => r.currency === 'KRW' && r.merchantId === merchantId,
    ).carriedCost,
    101,
  );
  // Voiding a draft consol releases membership without cancelling the shipment.
  const vg = (
    await request('admin', '/api/consols', 'POST', {
      requestId: uuid(),
      flightId: target,
      number: 'VOID-CONS',
      provider: '시험',
      note: '',
    })
  ).id;
  await action(vg, 'add', { orderIds: [spare] });
  await action(vg, 'void');
  await request('merchant', '/api/orders/' + spare, 'PATCH', {
    action: 'cancel',
    reason: '미인수 오더 취소',
  });
  eq(
    (await request('merchant', '/api/orders/' + spare)).order.status,
    'cancelled',
  );
  eq((await info(vg)).items[0].activeKey, null);
  const histList = await request('admin', '/api/rollovers?flightId=' + fid);
  eq(histList.rows.length >= 4, true);
  eq(
    (await request('admin', '/api/rollovers/' + mp.requestId)).items[0]
      .sourceMaster,
    '555-SOURCE-401',
  );
  const plan = (
    await db
      .prepare(
        'EXPLAIN QUERY PLAN SELECT orderId FROM shipment_flights WHERE flightId=?',
      )
      .bind(target)
      .all()
  ).results;
  eq(
    plan.some((p) => String(p.detail).includes('idx_order_routes_flight')),
    true,
  );
  await request('admin', '/api/consols?page=-1', 'GET', undefined, 400);
  await request('admin', '/api/rollovers?page=-1', 'GET', undefined, 400);
  return checks;
}
