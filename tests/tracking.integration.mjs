import assert from 'node:assert/strict';
export async function testTracking({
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
    },
    uuid = () => crypto.randomUUID(),
    utc = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const schedule = {
    requestId: uuid(),
    code: 'TRACK101',
    airline: '추적 시험 항공',
    origin: 'ICN',
    destination: 'PVG',
    departureAt: utc(8),
    arrivalAt: utc(10),
    cutoffAt: utc(6),
    timezone: 'Asia/Shanghai',
    hubId: hub,
    status: 'open',
    note: '',
  };
  const fid = (await request('admin', '/api/flights', 'POST', schedule)).id;
  const flight = async () =>
    (await request('admin', '/api/flights?q=TRACK101')).flights.find(
      (f) => f.id === fid,
    );
  await request('admin', `/api/flights/${fid}/rates`, 'POST', {
    currency: 'USD',
    merchantUnit: 'box',
    merchantRate: 2.5,
    driverUnit: 'box',
    driverRate: 1,
    flightRevision: (await flight()).revision,
  });
  async function order(who = 'merchant', overrides = {}) {
    const f = await flight();
    return (
      await request(who, '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        flightId: fid,
        flightRevision: f.revision,
        rateRevision: f.rates[0].revision,
        currency: 'USD',
        ...overrides,
      })
    ).id;
  }
  const oid = await order(),
    oid2 = await order(),
    otherId = await order('other'),
    cancelled = await order();
  await request('merchant', `/api/orders/${cancelled}`, 'PATCH', {
    action: 'cancel',
    reason: '시험 취소',
  });
  const url = `/api/tracking/${oid}`;
  await request(null, '/api/tracking', 'GET', undefined, 401);
  await request(null, url, 'GET', undefined, 401);
  await request('other', url, 'GET', undefined, 403);
  await request('driver', url, 'GET', undefined, 403);
  await request('merchant', '/api/tracking?page=-1', 'GET', undefined, 400);
  const listing = await request(
    'merchant',
    '/api/tracking?q=TRACK101&merchantId=' + other,
  );
  eq(listing.orders.length, 3);
  eq(
    listing.orders.every((o) => o.merchantId === merchant),
    true,
  );
  eq(
    listing.orders.every((o) => !('fee' in o) && !('qrToken' in o)),
    true,
  );
  const masterBase = {
    masterNumber: '180-12345675',
    trackingUrl: 'https://example.test/tracking/180-12345675',
    stage: 'registered',
    occurredAt: utc(-1),
    location: 'ICN',
    note: '마스터 연결 시험',
  };
  const master = async () =>
    (await request('admin', `/api/flights/${fid}/master`)).master;
  const masterBody = async (extra = {}) => ({
    ...masterBase,
    flightRevision: (await flight()).revision,
    revision: (await master())?.revision || '',
    ...extra,
  });
  await request(
    'merchant',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody(),
    403,
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({ trackingUrl: 'http://example.test' }),
    400,
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({ occurredAt: utc(2) }),
    400,
  );
  const oldMasterRequest = await masterBody();
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    oldMasterRequest,
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    oldMasterRequest,
    409,
  );
  eq(
    (await request('merchant', url)).master.masterNumber,
    masterBase.masterNumber,
  );
  const afterMaster = await order();
  eq(
    (await request('merchant', `/api/tracking/${afterMaster}`)).master
      .masterNumber,
    masterBase.masterNumber,
  );
  eq(
    (await request('merchant', '/api/tracking?q=180-12345675')).orders.length,
    4,
  );
  await request('admin', `${url}/delivery`, 'POST', { driverId: driver }, 409);
  await request(
    'merchant',
    `${url}/delivery`,
    'POST',
    { driverId: driver },
    403,
  );
  const token = (await request('merchant', `/api/orders/${oid}`)).order.qrToken;
  const scan = (stage, parcel) => ({
    code: `DBM:${token}:${parcel}`,
    stage,
    hubId: hub,
  });
  await request('driver', '/api/scan', 'POST', scan('destination', 1), 403);
  await request('admin', `/api/orders/${oid}`, 'PATCH', {
    action: 'assign',
    driverId: driver,
  });
  for (const parcel of [1, 2])
    await request('driver', '/api/scan', 'POST', scan('pickup', parcel));
  await request('admin', '/api/scan', 'POST', scan('receive', 1));
  eq((await request('merchant', url)).order.receivedCount, 1);
  eq((await request('merchant',url)).delivery,null);
  await request('admin', '/api/scan', 'POST', scan('receive', 2));
  eq(
    (await request('merchant', url)).timeline.some(
      (e) => e.label === '입고 마감 완료',
    ),
    true,
  );
  // Separate final-mile driver, with a different hub and no access to the pickup/price APIs.
  const finalDriver = (
    await request('admin', '/api/directory/partners', 'POST', {
      kind: 'driver',
      name: '최종배송 시험 기사',
      phone: '01000000000',
      address: '시험 배송지',
      hubId: secondHub,
      vehicle: '시험차',
      capacity: 100,
      active: true,
      available: true,
    })
  ).id;
  const invite = await request('admin', '/api/invites', 'POST', {
    partnerId: finalDriver,
  });
  await request('delivery-user', '/api/invites', 'POST', {
    action: 'accept',
    token: invite.token,
  });
  eq(
    (await request('delivery-user', '/api/flights?q=TRACK101')).flights.length,
    0,
  );
  await request('admin', `${url}/delivery`, 'POST', { driverId: finalDriver });
  await request(
    'admin',
    `${url}/delivery`,
    'POST',
    { driverId: driver, revision: '' },
    409,
  );
  await request('delivery-user', `/api/orders/${oid}`, 'GET', undefined, 403);
  eq(
    (await request('delivery-user', '/api/tracking?delivery=1')).orders.map(
      (o) => o.id,
    ),
    [oid],
  );
  eq(
    (await request('delivery-user', '/api/flights?q=TRACK101')).flights.length,
    1,
  );
  eq(
    (await request('delivery-user', `/api/flights/${fid}/master`)).master
      .masterNumber,
    masterBase.masterNumber,
  );
  const assigned = (await request('delivery-user', url)).delivery;
  eq('signatureKey' in assigned, false);
  eq('signatureHash' in assigned, false);
  // Synthetic test scribble, never a real person's signature.
  const strokes = [
    [
      [20, 100],
      [30, 70],
      [40, 130],
      [60, 50],
      [80, 100],
      [110, 75],
      [130, 120],
      [150, 90],
      [190, 100],
    ],
  ];
  const completion = {
    requestId: uuid(),
    recipientName: '테스트 수취인',
    recipientConfirmed: true,
    strokes,
    revision: assigned.revision,
  };
  await request('merchant', `${url}/complete`, 'POST', completion, 403);
  await request('driver', `${url}/complete`, 'POST', completion, 403);
  await request('delivery-user', `${url}/complete`, 'POST', completion, 409);
  await request('driver', '/api/scan', 'POST', scan('destination', 1), 403);
  await request('merchant', '/api/scan', 'POST', scan('destination', 1), 403);
  await request('delivery-user', '/api/scan', 'POST', scan('destination', 1));
  eq(
    (
      await request(
        'delivery-user',
        '/api/scan',
        'POST',
        scan('destination', 1),
      )
    ).duplicate,
    true,
  );
  await request(
    'admin',
    `${url}/delivery`,
    'POST',
    {
      driverId: driver,
      revision: (await request('admin', url)).delivery.revision,
    },
    409,
  );
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    {
      ...completion,
      revision: (await request('delivery-user', url)).delivery.revision,
    },
    409,
  );
  await request('delivery-user', '/api/scan', 'POST', scan('destination', 2));
  const current = (await request('delivery-user', url)).delivery;
  const proofBody = { ...completion, revision: current.revision };
  await request('delivery-user', `${url}/complete`, 'POST', completion, 409);
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    { ...proofBody, recipientConfirmed: false },
    400,
  );
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    { ...proofBody, strokes: [] },
    400,
  );
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    { ...proofBody, strokes: [Array(9).fill([2, 2])] },
    400,
  );
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    {
      ...proofBody,
      strokes: [
        [
          [601, 100],
          [20, 20],
        ],
      ],
    },
    400,
  );
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    { ...proofBody, strokes: [Array(2501).fill([2, 2])] },
    400,
  );
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    { ...proofBody, recipientName: '' },
    400,
  );
  await request('delivery-user', `${url}/signature`, 'GET', undefined, 404);
  const attempts = [proofBody, { ...proofBody, requestId: uuid() }];
  const results = await Promise.all(
    attempts.map((body) =>
      mf.dispatchFetch('https://test.local' + url + '/complete', {
        method: 'POST',
        headers: {
          'oai-authenticated-user-id': 'delivery-user',
          'oai-authenticated-user-email': 'delivery-user@example.test',
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    ),
  );
  eq(
    results.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  for (const r of results) await r.text();
  const winning = attempts[results.findIndex((r) => r.status === 200)];
  await request('delivery-user', `${url}/complete`, 'POST', winning);
  await request(
    'delivery-user',
    `${url}/complete`,
    'POST',
    { ...winning, recipientName: '다른 수취인' },
    409,
  );
  const completed = await request('merchant', url);
  eq(completed.delivery.status, 'delivered');
  eq(completed.delivery.recipientName, '테스트 수취인');
  eq(completed.order.status, 'received');
  eq(
    completed.timeline.filter((e) => e.label === '배송 완료 · 수취인 서명')
      .length,
    1,
  );
  eq(
    (
      await request('merchant', '/api/tracking?status=delivered&q=TRACK101')
    ).orders.map((o) => o.id),
    [oid],
  );
  await request('other', `${url}/signature`, 'GET', undefined, 403);
  await request(null, `${url}/signature`, 'GET', undefined, 401);
  const proof = await mf.dispatchFetch(
    'https://test.local' + url + '/signature',
    {
      headers: {
        'oai-authenticated-user-id': users.merchant,
        'oai-authenticated-user-email': users.merchant + '@example.test',
      },
    },
  );
  eq(proof.status, 200);
  eq(proof.headers.get('content-type'), 'image/svg+xml');
  eq(proof.headers.get('cache-control'), 'private, no-store');
  const svg = await proof.text();
  eq(svg.includes('20,100'), true);
  eq(svg.includes('<script'), false);
  const bucket = await mf.getR2Bucket('FILES');
  eq(
    (await bucket.list({ prefix: `delivery-proof/${oid}/` })).objects.length,
    1,
  );
  const row = await db
    .prepare('SELECT signatureKey FROM deliveries WHERE orderId=?')
    .bind(oid)
    .first();
  eq((await bucket.get(row.signatureKey)) !== null, true);
  await request(
    'admin',
    `${url}/delivery`,
    'POST',
    { driverId: driver, revision: completed.delivery.revision },
    409,
  );
  eq(
    (
      await request(
        'delivery-user',
        '/api/scan',
        'POST',
        scan('destination', 1),
      )
    ).duplicate,
    true,
  );
  // One official document per company, with only that company's orders and immutable snapshots.
  const alertBody = {
    requestId: uuid(),
    type: 'customs',
    severity: 'critical',
    title: '통관 서류 보완 안내',
    body: '시험 공문입니다. 원산지 서류를 확인해 주세요.',
  };
  await request(
    'merchant',
    `/api/flights/${fid}/alerts`,
    'POST',
    alertBody,
    403,
  );
  await request('driver', '/api/alerts', 'GET', undefined, 403);
  await request(
    'admin',
    `/api/flights/${fid}/alerts`,
    'POST',
    { ...alertBody, body: '' },
    400,
  );
  const aid = (
    await request('admin', `/api/flights/${fid}/alerts`, 'POST', alertBody)
  ).id;
  await request('admin', `/api/flights/${fid}/alerts`, 'POST', alertBody);
  await request(
    'admin',
    `/api/flights/${fid}/alerts`,
    'POST',
    { ...alertBody, title: '변경' },
    409,
  );
  const notices = await request('admin', '/api/notices?alertId=' + aid);
  eq(notices.total, 2);
  const own = notices.notices.find((n) => n.merchantId === merchant),
    foreign = notices.notices.find((n) => n.merchantId === other);
  const ownDetail = await request('merchant', `/api/notices/${own.id}`);
  eq(
    ownDetail.orders.map((o) => o.orderId).sort((a, b) => a.localeCompare(b)),
    [oid, oid2, afterMaster].sort((a, b) => a.localeCompare(b)),
  );
  eq(ownDetail.notice.masterNumber, masterBase.masterNumber);
  await request('other', `/api/notices/${own.id}`, 'GET', undefined, 403);
  await request('merchant', `/api/notices/${foreign.id}`, 'PATCH', {}, 403);
  await request('driver', '/api/notices', 'GET', undefined, 403);
  await request('admin', `/api/notices/${own.id}`, 'PATCH', {}, 403);
  eq(
    (
      await request(
        'merchant',
        '/api/notices?alertId=' + aid + '&merchantId=' + other,
      )
    ).total,
    1,
  );
  await request('merchant', `/api/notices/${own.id}`, 'PATCH', {});
  const readAt = (await request('merchant', `/api/notices/${own.id}`)).notice
    .readAt;
  await request('merchant', `/api/notices/${own.id}`, 'PATCH', {});
  eq(
    (await request('merchant', `/api/notices/${own.id}`)).notice.readAt,
    readAt,
  );
  eq(
    (await request('admin', '/api/alerts?flightId=' + fid)).alerts[0].unread,
    1,
  );
  eq((await request('merchant', url)).alerts[0].id, aid);
  eq((await flight()).alerts[0].id, aid);
  // A newly joining company receives the active warning in the same order-creation transaction.
  const third = (
    await request('admin', '/api/directory/partners', 'POST', {
      kind: 'merchant',
      name: '후속 시험 업체',
      phone: '01000000000',
      address: '시험 주소',
      hubId: hub,
      vehicle: '',
      capacity: 1,
      active: true,
      available: false,
    })
  ).id;
  const thirdInvite = await request('admin', '/api/invites', 'POST', {
    partnerId: third,
  });
  await request('third-user', '/api/invites', 'POST', {
    action: 'accept',
    token: thirdInvite.token,
  });
  await request(
    'third-user',
    `/api/flights/${fid}/master`,
    'GET',
    undefined,
    403,
  );
  const thirdId = await order('third-user');
  eq((await request('third-user', '/api/notices?alertId=' + aid)).total, 1);
  await order();
  eq((await request('admin', '/api/notices?alertId=' + aid)).total, 3);
  eq(
    (await request('merchant', `/api/notices/${own.id}`)).orders,
    ownDetail.orders,
  );
  await request('other', `/api/orders/${otherId}`, 'PATCH', {
    action: 'cancel',
    reason: '통관 시험 취소',
  });
  await request('third-user', `/api/orders/${thirdId}`, 'PATCH', {
    action: 'cancel',
    reason: '시험 취소',
  });
  const alert = (
    await request('admin', '/api/alerts?flightId=' + fid)
  ).alerts.find((a) => a.id === aid);
  await request(
    'merchant',
    `/api/alerts/${aid}`,
    'PATCH',
    { revision: alert.revision, resolution: '시험 해결' },
    403,
  );
  await request(
    'admin',
    `/api/alerts/${aid}`,
    'PATCH',
    { revision: 'stale', resolution: '시험 해결' },
    409,
  );
  await request('admin', `/api/alerts/${aid}`, 'PATCH', {
    revision: alert.revision,
    resolution: '보완 서류 확인 완료',
  });
  await request(
    'admin',
    `/api/alerts/${aid}`,
    'PATCH',
    { revision: alert.revision, resolution: '재요청' },
    409,
  );
  eq((await request('admin', '/api/notices?alertId=' + aid)).total, 6);
  eq(
    (await request('other', '/api/notices?alertId=' + aid)).notices.filter(
      (n) => n.kind === 'resolved',
    ).length,
    1,
  );
  eq(
    (await request('merchant', `/api/notices/${own.id}`)).notice.body,
    ownDetail.notice.body,
  );
  eq((await request('merchant', url)).alerts.length, 0);
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({ stage: 'departed', occurredAt: utc(-0.8) }),
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({ stage: 'registered', occurredAt: utc(-0.7) }),
    409,
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({
      masterNumber: '180-99999999',
      stage: 'arrived',
      occurredAt: utc(-0.6),
    }),
    409,
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({ stage: 'arrived', occurredAt: utc(-0.5) }),
  );
  eq(
    (await request('merchant', url)).timeline.filter(
      (e) => e.source === 'master',
    ).length,
    3,
  );
  eq((await flight()).status, 'departed');
  const departedFlight = await flight();
  await request(
    'admin',
    `/api/flights/${fid}`,
    'PATCH',
    { ...departedFlight, status: 'open' },
    409,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    {
      ...base,
      requestId: uuid(),
      flightId: fid,
      flightRevision: departedFlight.revision,
      rateRevision: departedFlight.rates[0].revision,
      currency: 'USD',
    },
    409,
  );
  const beforeCancel = await flight();
  await request('admin', `/api/flights/${fid}`, 'PATCH', {
    ...beforeCancel,
    status: 'cancelled',
    note: '시험 운항 취소',
  });
  const cancelledAlerts = (
    await request('admin', '/api/alerts?flightId=' + fid)
  ).alerts;
  eq(cancelledAlerts.length, 1);
  eq(cancelledAlerts[0].type, 'cancelled');
  eq(cancelledAlerts[0].severity, 'critical');
  eq(
    (await request('admin', '/api/notices?alertId=' + cancelledAlerts[0].id))
      .total,
    1,
  );
  await request(
    'admin',
    `/api/flights/${fid}/master`,
    'POST',
    await masterBody({ stage: 'customs_released', occurredAt: utc(-0.2) }),
    409,
  );
  return checks;
}
