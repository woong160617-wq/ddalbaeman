import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
export async function testIntegrations20({
  request,
  mf,
  db,
  base,
  hub,
  users,
}) {
  let checks = 0;
  const eq = (a, b) => {
      assert.deepEqual(a, b);
      checks++;
    },
    uuid = () => crypto.randomUUID(),
    utc = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const provider = {
    id: uuid(),
    name: '자료 시험 운송사',
    kind: 'airline',
    revision: '',
    active: true,
    reason: 'API 미보유 자료 등록',
    codes: [
      { code: 'DEP', stage: 'departed' },
      { code: 'DONE', stage: 'delivered' },
      { code: 'EX', stage: 'exception' },
    ],
  };
  await request('merchant', '/api/integrations', 'POST', provider, 403);
  await request(
    'staff12-reception',
    '/api/integrations',
    'POST',
    provider,
    403,
  );
  await request('staff12-dispatch', '/api/integrations', 'POST', provider);
  const p = (await request('admin', '/api/integrations')).rows.find(
    (x) => x.id === provider.id,
  );
  eq((await request('admin', '/api/integrations')).readiness, {
    adapter: 'manual_file_v1',
    apiConnected: false,
    automaticPolling: false,
    externalSending: false,
  });
  const fid = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'EXT201',
      airline: '추적 자료 시험',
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
  let f = (await request('admin', '/api/flights?q=EXT201')).flights[0];
  await request('admin', `/api/flights/${fid}/rates`, 'POST', {
    flightRevision: f.revision,
    currency: 'USD',
    merchantUnit: 'kg',
    merchantRate: 1,
    driverUnit: 'box',
    driverRate: 0,
  });
  f = (await request('merchant', '/api/flights?q=EXT201')).flights[0];
  const make = (who) =>
    request(who, '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
      flightId: fid,
      flightRevision: f.revision,
      rateRevision: f.rates[0].revision,
      currency: 'USD',
      weight: 2,
      boxes: 1,
    });
  const a = (await make('merchant')).id,
    b = (await make('other')).id,
    order = (await request('merchant', '/api/orders/' + a)).order;
  const event = {
      externalId: 'MASTER-E1',
      refType: 'master',
      reference: '180-20202020',
      code: 'DEP',
      occurredAt: utc(-0.2),
      location: 'CAN',
      note: '운송사 전달 자료',
    },
    ingest = (rows) =>
      request('admin', '/api/integrations/events', 'POST', {
        providerId: p.id,
        providerRevision: p.revision,
        source: 'manual',
        rows,
      });
  const staged = (await ingest([event])).results[0];
  eq(staged.status, 'pending');
  eq((await ingest([event])).results[0].duplicate, true);
  eq(
    (await ingest([{ ...event, note: '내용 변경' }])).results[0].status,
    'invalid',
  );
  const process = (ids) =>
    request('admin', '/api/integrations/process', 'POST', { ids });
  eq((await process([staged.id])).results[0].status, 'failed');
  await request('merchant', '/api/integrations/events', 'GET', undefined, 403);
  await request('admin', '/api/flights/' + fid + '/master', 'POST', {
    flightRevision: f.revision,
    revision: '',
    masterNumber: event.reference,
    trackingUrl: '',
    stage: 'registered',
    occurredAt: utc(-1),
    location: 'CAN',
    note: '',
  });
  const rawProcess = () =>
    mf
      .dispatchFetch('https://test.local/api/integrations/process', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': users.admin,
          'oai-authenticated-user-email': users.admin + '@example.test',
        },
        body: JSON.stringify({ ids: [staged.id] }),
      })
      .then(async (r) => ({ status: r.status, data: await r.json() }));
  const raced = await Promise.all([rawProcess(), rawProcess()]);
  eq(
    raced.map((r) => r.status),
    [200, 200],
  );
  eq(
    raced.map((r) => r.data.results[0].status),
    ['applied', 'applied'],
  );
  eq(
    (
      await db
        .prepare('SELECT COUNT(*) n FROM external_notices WHERE eventId=?')
        .bind(staged.id)
        .first()
    ).n,
    2,
  );
  const notices = await request('merchant', '/api/external-notices');
  eq(notices.rows.length, 1);
  eq(notices.rows[0].merchantName, order.merchantName);
  const notice = notices.rows[0];
  await request(
    'admin',
    '/api/external-notices',
    'PATCH',
    { id: notice.id, action: 'read' },
    403,
  );
  await request(
    'other',
    '/api/external-notices',
    'PATCH',
    { id: notice.id, action: 'read' },
    403,
  );
  await request('merchant', '/api/external-notices', 'PATCH', {
    id: notice.id,
    action: 'read',
  });
  eq(
    !!(await request('merchant', '/api/external-notices')).rows[0].readAt,
    true,
  );
  await request('driver', '/api/external-notices', 'GET', undefined, 403);
  let tracking = await request('merchant', '/api/tracking/' + a);
  eq(tracking.timeline.filter((e) => e.source === 'external').length, 1);
  eq(tracking.master.stage, 'registered');
  await request('other', '/api/tracking/' + a, 'GET', undefined, 403);
  const doneEvent = {
      ...event,
      externalId: 'DELIVERY-E1',
      refType: 'order',
      reference: order.reference,
      code: 'DONE',
      occurredAt: utc(-0.1),
      note: '서명 첨부 없는 외부 통보',
    },
    done = (await ingest([doneEvent])).results[0];
  eq((await process([done.id])).results[0].status, 'applied');
  tracking = await request('merchant', '/api/tracking/' + a);
  eq(tracking.delivery, null);
  eq(
    tracking.timeline.some((e) => e.label.includes('수취 확인 별도')),
    true,
  );
  const guest = await request(
    null,
    '/api/guest-tracking',
    'POST',
    {
      token: order.qrToken,
      last4: order.customerPhone.replace(/\D/g, '').slice(-4),
    },
    200,
    { 'cf-connecting-ip': '198.51.100.20' },
  );
  eq(guest.signed, false);
  eq(guest.confirmedCount, 0);
  eq(guest.status.includes('배송 완료 통보'), false);
  eq(
    guest.timeline.some((e) => e.label.includes('외부자료')),
    true,
  );
  eq(JSON.stringify(guest).includes(doneEvent.note), false);
  const report = {
    id: notice.id,
    action: 'report',
    revision: notice.revision,
    requestId: uuid(),
    channel: '시험 채널',
    receipt: '모의 전달 확인',
    confirmed: true,
  };
  await request('merchant', '/api/external-notices', 'PATCH', report, 403);
  await request(
    'staff12-warehouse',
    '/api/external-notices',
    'PATCH',
    report,
    403,
  );
  await request('admin', '/api/external-notices', 'PATCH', report);
  await request('admin', '/api/external-notices', 'PATCH', report);
  eq(
    (await request('merchant', '/api/external-notices')).rows.find(
      (n) => n.id === notice.id,
    ).externalStatus,
    'reported_sent',
  );
  const row = (await request('admin', '/api/integrations/events?q=MASTER-E1'))
      .rows[0],
    dismiss = {
      id: row.id,
      revision: row.revision,
      requestId: uuid(),
      reason: '원문 오류 철회',
    };
  await request('admin', '/api/integrations/events', 'PATCH', dismiss);
  await request('admin', '/api/integrations/events', 'PATCH', dismiss);
  eq(
    (await request('merchant', '/api/tracking/' + a)).timeline.some(
      (e) => e.id === row.id,
    ),
    false,
  );
  eq(
    (await request('merchant', '/api/external-notices')).rows.find(
      (n) => n.eventId === row.id,
    ).withdrawn,
    1,
  );
  const download = await mf.dispatchFetch(
    'https://test.local/api/integrations/files',
    {
      headers: {
        'oai-authenticated-user-id': users.admin,
        'oai-authenticated-user-email': users.admin + '@example.test',
      },
    },
  );
  eq(download.status, 200);
  const wb = XLSX.read(new Uint8Array(await download.arrayBuffer()), {
      type: 'array',
    }),
    header = XLSX.utils.sheet_to_json(wb.Sheets['이벤트'], { header: 1 })[0];
  wb.Sheets['이벤트'] = XLSX.utils.aoa_to_sheet([
    header,
    ['FILE-1', 'order', order.reference, 'EX', utc(-0.05), 'CAN', '서류 확인'],
    ['FILE-2', 'order', order.reference, 'UNKNOWN', utc(-0.05), '', ''],
  ]);
  const fileForm = new FormData();
  fileForm.append(
    'file',
    new File(
      [XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true })],
      'carrier.xlsx',
    ),
  );
  fileForm.append('providerId', p.id);
  fileForm.append('providerRevision', p.revision);
  const file = await request(
    'admin',
    '/api/integrations/files',
    'POST',
    fileForm,
  );
  eq(file.rows[0].rowNumber, 2);
  eq(file.rows[0].stage, 'exception');
  eq(file.rows[1].input, null);
  const imported = (
    await request('admin', '/api/integrations/events', 'POST', {
      providerId: p.id,
      providerRevision: p.revision,
      source: 'file',
      filename: file.filename,
      rows: [file.rows[0].input],
    })
  ).results[0];
  await process([imported.id]);
  await request('admin', '/api/integrations', 'POST', {
    ...p,
    active: false,
    reason: '연동 준비 중지',
  });
  await request(
    'admin',
    '/api/integrations/events',
    'POST',
    {
      providerId: p.id,
      providerRevision: p.revision,
      source: 'manual',
      rows: [{ ...event, externalId: 'NEW' }],
    },
    409,
  );
  eq(
    (
      await request('admin', '/api/integrations/history?subjectId=' + staged.id)
    ).rows.some((e) => e.action === 'failed'),
    true,
  );
  eq((await request('other', '/api/external-notices')).rows.length, 1);
  eq(
    (await request('other', '/api/tracking/' + b)).timeline.some(
      (e) => e.id === done.id,
    ),
    false,
  );
  return checks;
}
