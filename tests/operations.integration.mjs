import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
export async function testOperations({
  request,
  mf,
  db,
  users,
  base,
  hub,
  driver,
}) {
  let checks = 0;
  const eq = (a, b) => {
      assert.deepEqual(a, b);
      checks++;
    },
    uuid = () => crypto.randomUUID(),
    utc = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const fid = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'OPS510',
      airline: '운영 시험',
      origin: 'ICN',
      destination: 'PVG',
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
    (await request('admin', '/api/flights?q=OPS510')).flights.find(
      (f) => f.id === fid,
    );
  for (const currency of ['KRW', 'CNY', 'USD', 'VND'])
    await request('admin', `/api/flights/${fid}/rates`, 'POST', {
      currency,
      merchantUnit: 'box',
      merchantRate: 100,
      driverUnit: 'box',
      driverRate: 10,
      flightRevision: (await flight()).revision,
    });
  const f = await flight(),
    oid = (
      await request('merchant', '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        flightId: fid,
        flightRevision: f.revision,
        rateRevision: f.rates.find((r) => r.currency === 'USD').revision,
        currency: 'USD',
      })
    ).id;
  const url = '/api/tracking/' + oid;
  await request('admin', '/api/orders/' + oid, 'PATCH', {
    action: 'assign',
    driverId: driver,
  });
  const token = (await request('merchant', '/api/orders/' + oid)).order.qrToken,
    scan = (stage, parcel) => ({
      code: `DBM:${token}:${parcel}`,
      stage,
      hubId: hub,
    });
  await request('admin', '/api/scan', 'POST', scan('receive', 1), 400);
  await request('driver', '/api/scan', 'POST', scan('pickup', 1));
  await request('admin', '/api/scan', 'POST', scan('receive', 1));
  eq((await request('merchant', url)).order.status, 'assigned');
  await request('admin', url + '/delivery', 'POST', { driverId: driver });
  await request('driver', '/api/scan', 'POST', scan('destination', 2), 409);
  await request('driver', '/api/scan', 'POST', scan('destination', 1));
  const strokes = [
    [
      [20, 100],
      [30, 70],
      [40, 130],
      [60, 50],
      [80, 100],
      [110, 75],
      [140, 120],
      [175, 60],
      [200, 110],
      [220, 90],
    ],
  ];
  const proof = {
    requestId: uuid(),
    revision: (await request('driver', url)).delivery.revision,
    recipientName: '부분 수취 시험',
    recipientConfirmed: true,
    strokes,
    parcels: [1],
  };
  await request('other', url + '/complete', 'POST', proof, 403);
  await request('driver', url + '/complete', 'POST', proof);
  await request('driver', url + '/complete', 'POST', proof);
  const partial = await request('merchant', url + '/parcels');
  eq(partial.remaining, 1);
  eq(partial.receipts.length, 1);
  eq(partial.receipts[0].parcels, [1]);
  eq((await request('driver', url)).delivery.status, 'in_transit');
  await request(
    'driver',
    url + '/complete',
    'POST',
    { ...proof, parcels: [2] },
    409,
  );
  await request(
    'other',
    url + '/receipts/' + proof.requestId,
    'GET',
    undefined,
    403,
  );
  const signature = await mf.dispatchFetch(
    'https://test.local' + url + '/receipts/' + proof.requestId,
    {
      headers: {
        'oai-authenticated-user-id': users.merchant,
        'oai-authenticated-user-email': users.merchant + '@example.test',
      },
    },
  );
  eq(signature.status, 200);
  eq(signature.headers.get('cache-control'), 'private, no-store');
  eq((await signature.text()).includes('<svg'), true);
  await request('driver', '/api/scan', 'POST', scan('pickup', 2));
  await request('admin', '/api/scan', 'POST', scan('receive', 2));
  eq(
    (await request('driver', '/api/scan', 'POST', scan('pickup', 1))).duplicate,
    true,
  );
  await request('driver', '/api/scan', 'POST', scan('destination', 2));
  await request('driver', url + '/complete', 'POST', {
    ...proof,
    requestId: uuid(),
    parcels: [2],
    revision: (await request('driver', url)).delivery.revision,
    recipientName: '두번째 시험 수취인',
  });
  const done = await request('merchant', url + '/parcels');
  eq(done.remaining, 0);
  eq(done.receipts.length, 2);
  eq((await request('driver', url)).delivery.status, 'delivered');
  await request(null, url + '/parcels', 'GET', undefined, 401);
  await request('other', url + '/parcels', 'GET', undefined, 403);
  // One claim per active type; immutable evidence, permissions and request replay.
  const claimBody = {
    requestId: uuid(),
    orderId: oid,
    kind: 'damage',
    description: '격리 시험 파손',
    parcels: [1],
  };
  const cid = (await request('merchant', '/api/claims', 'POST', claimBody)).id,
    cu = '/api/claims/' + cid;
  await request('merchant', '/api/claims', 'POST', claimBody);
  await request(
    'merchant',
    '/api/claims',
    'POST',
    { ...claimBody, requestId: uuid() },
    409,
  );
  await request('other', cu, 'GET', undefined, 403);
  await request('driver2', cu, 'GET', undefined, 403);
  await request('driver', cu);
  let detail = await request('admin', cu);
  const adminId = (await request('admin', '/api/workspace')).member.id;
  const assign = {
    requestId: uuid(),
    action: 'assign',
    note: '시험 배정',
    assignedTo: adminId,
    dueAt: utc(3),
    revision: detail.claim.revision,
  };
  await request('merchant', cu, 'POST', assign, 403);
  await request('admin', cu, 'POST', assign);
  await request('admin', cu, 'POST', assign);
  const file = new FormData();
  file.append(
    'file',
    new File(
      [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])],
      'test.png',
      { type: 'image/png' },
    ),
  );
  await request('merchant', cu + '/files', 'POST', file);
  detail = await request('admin', cu);
  eq(detail.files.length, 1);
  await request(
    'other',
    cu + '/files/' + detail.files[0].id,
    'GET',
    undefined,
    403,
  );
  const resolve = {
    requestId: uuid(),
    action: 'resolve',
    note: '시험 지급 기록',
    resolution: 'compensation',
    amount: 12.34,
    transactionRef: 'TEST-ONLY-NO-TRANSFER',
    revision: detail.claim.revision,
  };
  await request('admin', cu, 'POST', { ...resolve, amount: 0 }, 400);
  await request('admin', cu, 'POST', resolve);
  await request('admin', cu, 'POST', resolve);
  await request('admin', cu, 'POST', { ...resolve, amount: 13 }, 409);
  detail = await request('merchant', cu);
  eq(detail.claim.amount, 1234);
  eq(detail.claim.status, 'resolved');
  eq(detail.events.length, 3);
  await request('merchant', cu + '/files', 'POST', file, 409);
  const reopen = {
    requestId: uuid(),
    revision: detail.claim.revision,
    action: 'reopen',
    note: '재검토 시험',
  };
  await request('admin', cu, 'POST', reopen);
  await request('admin', cu, 'POST', reopen);
  eq((await request('admin', cu)).claim.amount, 0);
  // Automatic monitor state, acknowledgement, deduplication, resolution and recurrence.
  await request('merchant', '/api/monitor', 'GET', undefined, 403);
  await request('driver', '/api/monitor', 'POST', { action: 'check' }, 403);
  const pending = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
      flightId: fid,
      flightRevision: f.revision,
      rateRevision: f.rates.find((r) => r.currency === 'USD').revision,
      currency: 'USD',
    })
  ).id;
  await db
    .prepare('UPDATE orders SET deadline=?,updatedAt=? WHERE id=?')
    .bind(utc(0.1), utc(-48), pending)
    .run();
  await request('admin', '/api/monitor', 'POST', { action: 'check' });
  const flags = await db
    .prepare('SELECT * FROM monitor_flags WHERE entityId=?')
    .bind(pending)
    .all();
  eq(
    flags.results.some((r) => r.kind === 'cutoff'),
    true,
  );
  eq(
    flags.results.some((r) => r.kind === 'stale'),
    true,
  );
  const flag = flags.results.find((r) => r.kind === 'cutoff'),
    ack = {
      action: 'ack',
      id: flag.id,
      revision: flag.revision,
      requestId: uuid(),
      note: '시험 확인',
    };
  await request('admin', '/api/monitor', 'POST', ack);
  await request('admin', '/api/monitor', 'POST', ack);
  await request('admin', '/api/monitor', 'POST', { action: 'check' });
  eq(
    (
      await db
        .prepare('SELECT status FROM monitor_flags WHERE id=?')
        .bind(flag.id)
        .first()
    ).status,
    'ack',
  );
  await db
    .prepare('UPDATE orders SET deadline=?,updatedAt=? WHERE id=?')
    .bind(utc(5), utc(0), pending)
    .run();
  await request('admin', '/api/monitor', 'POST', { action: 'check' });
  eq(
    (
      await db
        .prepare('SELECT status FROM monitor_flags WHERE id=?')
        .bind(flag.id)
        .first()
    ).status,
    'resolved',
  );
  await db
    .prepare('UPDATE orders SET deadline=? WHERE id=?')
    .bind(utc(0.1), pending)
    .run();
  await request('admin', '/api/monitor', 'POST', { action: 'check' });
  eq(
    (
      await db
        .prepare('SELECT status FROM monitor_flags WHERE id=?')
        .bind(flag.id)
        .first()
    ).status,
    'open',
  );
  // Template -> preview -> partial commit -> replay. All four currencies and duplicate references.
  const headers = {
    'oai-authenticated-user-id': users.merchant,
    'oai-authenticated-user-email': users.merchant + '@example.test',
  };
  const template = await mf.dispatchFetch(
    'https://test.local/api/bulk-orders/template',
    { headers },
  );
  eq(template.status, 200);
  const wb = XLSX.read(new Uint8Array(await template.arrayBuffer()), {
      type: 'array',
    }),
    columns = XLSX.utils.sheet_to_json(wb.Sheets['오더'], { header: 1 })[0];
  const row = (ref, currency = 'USD') => [
    ref,
    '试验收货人',
    '13800000000',
    '广州试验地址',
    '서울 시험 공장',
    '01000000000',
    '试验货物',
    1,
    1,
    currency,
    utc(-1),
    '测试',
    '',
  ];
  const rows = [
    row('OPS-A'),
    row('OPS-B', 'KRW'),
    row('OPS-C', 'CNY'),
    row('OPS-D', 'VND'),
    row('OPS-A'),
    row('OPS-E'),
  ];
  rows[5][2] = 13800000000;
  const upload = (rows, requestId = uuid()) => {
    wb.Sheets['오더'] = XLSX.utils.aoa_to_sheet([columns, ...rows]);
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
        'orders.xlsx',
        {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ),
    );
    form.append('flightId', fid);
    form.append('requestId', requestId);
    return form;
  };
  await request('driver', '/api/bulk-orders', 'POST', upload(rows), 403);
  const bid = (
      await request('merchant', '/api/bulk-orders', 'POST', upload(rows))
    ).id,
    bu = '/api/bulk-orders/' + bid;
  let preview = await request('merchant', bu);
  eq(
    preview.rows.map((r) => r.status),
    ['valid', 'valid', 'valid', 'valid', 'invalid', 'invalid'],
  );
  await request('other', bu, 'GET', undefined, 403);
  const selected = preview.rows.slice(0, 4).map((r) => r.id);
  await request('merchant', bu, 'POST', { rowIds: selected });
  await request('merchant', bu, 'POST', { rowIds: selected });
  preview = await request('merchant', bu);
  eq(preview.rows.filter((r) => r.status === 'done').length, 4);
  const count = await db
    .prepare(
      'SELECT count(*) n FROM orders WHERE id IN (SELECT orderId FROM bulk_rows WHERE batchId=?)',
    )
    .bind(bid)
    .first();
  eq(count.n, 4);
  const again = (
    await request(
      'merchant',
      '/api/bulk-orders',
      'POST',
      upload(rows.slice(0, 4)),
    )
  ).id;
  eq(
    (await request('merchant', '/api/bulk-orders/' + again)).rows.every(
      (r) => r.status === 'done',
    ),
    true,
  );
  const changed = row('OPS-A');
  changed[3] = '다른 주소';
  const conflict = (
    await request('merchant', '/api/bulk-orders', 'POST', upload([changed]))
  ).id;
  eq(
    (await request('merchant', '/api/bulk-orders/' + conflict)).rows[0].status,
    'invalid',
  );
  await request(
    'merchant',
    '/api/bulk-orders',
    'POST',
    upload(Array.from({ length: 101 }, (_, i) => row('TOO-' + i))),
    400,
  );
  const hundred = (
    await request(
      'merchant',
      '/api/bulk-orders',
      'POST',
      upload(Array.from({ length: 100 }, (_, i) => row('HUNDRED-' + i))),
    )
  ).id;
  const hd = await request('merchant', '/api/bulk-orders/' + hundred);
  eq(hd.rows.length, 100);
  eq(
    hd.rows.every((r) => r.status === 'valid'),
    true,
  );

  for (let i = 0; i < hd.rows.length; i += 10)
    await request('merchant', '/api/bulk-orders/' + hundred, 'POST', {
      rowIds: hd.rows.slice(i, i + 10).map((r) => r.id),
    });
  eq(
    (await request('merchant', '/api/bulk-orders/' + hundred)).rows.filter(
      (r) => r.status === 'done',
    ).length,
    100,
  );
  // Expiry warnings use the same persisted current flight rate and contract rows.
  await db
    .prepare(
      "UPDATE flight_rates SET weightRules=json_set(weightRules,'$.validUntil',?) WHERE flightId=? AND currency='USD'",
    )
    .bind(utc(2), fid)
    .run();
  const merchantId = (await request('merchant', '/api/workspace')).member
    .partnerId;
  await request('admin', '/api/flights/' + fid + '/contracts', 'POST', {
    requestId: uuid(),
    flightRevision: (await flight()).revision,
    merchantId,
    currency: 'USD',
    name: '운영 만료 점검',
    validFrom: new Date(
      Math.floor((Date.now() - 3600000) / 60000) * 60000,
    ).toISOString(),
    validUntil: new Date(
      Math.floor((Date.now() + 7200000) / 60000) * 60000,
    ).toISOString(),
    unit: 'box',
    tiers: [{ upTo: null, unitPrice: 100 }],
    active: 1,
  });
  await request('admin', '/api/monitor', 'POST', { action: 'check' });
  const expiry = await db
    .prepare('SELECT kind FROM monitor_flags WHERE entityId=? AND status<>?')
    .bind(fid, 'resolved')
    .all();
  eq(
    expiry.results.some((r) => r.kind === 'rate'),
    true,
  );
  eq(
    expiry.results.some((r) => r.kind === 'contract'),
    true,
  );
  eq(
    !!(await db
      .prepare(
        "SELECT id FROM monitor_flags WHERE entityId=? AND kind='packing' AND status<>'resolved'",
      )
      .bind(oid)
      .first()),
    true,
  );
  // New claim resolution links a real same-merchant replacement order; other merchant is denied.
  const replacement = hd.rows[0].orderId,
    secondClaim = (
      await request('merchant', '/api/claims', 'POST', {
        requestId: uuid(),
        orderId: oid,
        kind: 'loss',
        description: '재배송 연결 시험',
        parcels: [2],
      })
    ).id;
  const loss = await request('admin', '/api/claims/' + secondClaim);
  await request('admin', '/api/claims/' + secondClaim, 'POST', {
    requestId: uuid(),
    revision: loss.claim.revision,
    action: 'resolve',
    note: '기존 별도 오더 연결',
    resolution: 'replacement',
    replacementOrderId: replacement,
  });
  eq(
    (await request('merchant', '/api/claims/' + secondClaim)).claim
      .replacementOrderId,
    replacement,
  );
  const chinese = await mf.dispatchFetch('https://test.local/track', {
    headers: { cookie: 'ddalbae-locale=zh' },
  });
  eq(chinese.status, 200);
  const html = await chinese.text();
  eq(html.includes('lang="zh-CN"'), true);
  eq(html.includes('电话后4位'), true);
  for (const [code, tag, label] of [
    ['en', 'en', 'Last 4 digits of recipient phone'],
    ['vi', 'vi', '4 số cuối điện thoại người nhận'],
    ['ja', 'ja', '受取人の電話番号下4桁'],
    ['ru', 'ru', 'Последние 4 цифры телефона получателя'],
    ['es', 'es', 'Últimos 4 dígitos del teléfono del destinatario'],
    ['invalid', 'ko', '전화번호 끝 4자리'],
  ]) {
    const response = await mf.dispatchFetch('https://test.local/track', {
      headers: { cookie: 'ddalbae-locale=' + code },
    });
    eq(response.status, 200);
    const content = await response.text();
    eq(content.includes('lang="' + tag + '"'), true);
    eq(content.includes(label), true);
    for (const nativeName of [
      '한국어',
      'English',
      '简体中文',
      'Tiếng Việt',
      '日本語',
      'Русский',
      'Español',
    ])
      eq(content.includes(nativeName), true);
  }
  await request(null, '/api/device-session', 'GET', undefined, 401);
  eq((await request('driver', '/api/device-session')).role, 'driver');
  return checks;
}
