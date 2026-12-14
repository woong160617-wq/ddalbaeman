import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { testPackingEdges } from './packing-edge.integration.mjs';
export async function testPacking({
  request,
  mf,
  users,
  db,
  base,
  merchant,
  other,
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
  async function binary(who, url) {
    const r = await mf.dispatchFetch('https://test.local' + url, {
      headers: {
        'oai-authenticated-user-id': users[who] || who,
        'oai-authenticated-user-email': (users[who] || who) + '@example.test',
      },
    });
    eq(r.status, 200);
    eq(r.headers.get('cache-control'), 'private, no-store');
    return new Uint8Array(await r.arrayBuffer());
  }
  const write = (wb) =>
    new Uint8Array(
      XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }),
    );
  const schedule = {
    requestId: uuid(),
    code: 'PACK101',
    airline: '시험 항공',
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
    (await request('admin', '/api/flights?q=PACK101')).flights.find(
      (f) => f.id === fid,
    );
  await request('admin', `/api/flights/${fid}/rates`, 'POST', {
    currency: 'USD',
    merchantRate: 5,
    driverRate: 1,
    merchantUnit: 'kg',
    driverUnit: 'box',
    flightRevision: (await flight()).revision,
  });
  async function order(who = 'merchant', extra = {}) {
    const f = await flight();
    return (
      await request(who, '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        flightId: fid,
        flightRevision: f.revision,
        rateRevision: f.rates[0].revision,
        currency: 'USD',
        ...extra,
      })
    ).id;
  }
  const oid = await order(),
    oid2 = await order('other'),
    missing = await order();
  const url = (id) => `/api/orders/${id}/packing`;
  await request(null, '/api/packing', 'GET', undefined, 401);
  await request('driver', '/api/packing', 'GET', undefined, 403);
  await request('other', url(oid), 'GET', undefined, 403);
  await request('driver', url(oid) + '/template', 'GET', undefined, 403);
  await request('other', url(oid) + '/template', 'GET', undefined, 403);
  await request('merchant', '/api/packing?page=-1', 'GET', undefined, 400);
  eq(
    (
      await request(
        'merchant',
        '/api/packing?flightId=' + fid + '&merchantId=' + other,
      )
    ).orders.every((o) => o.merchantId === merchant),
    true,
  );
  const templateBytes = await binary('merchant', url(oid) + '/template'),
    template = XLSX.read(templateBytes, { type: 'array' });
  eq(template.SheetNames, ['기본정보', '박스', '품목', '작성안내']);
  eq(template.Sheets['기본정보'].B3.v, oid);
  const bHeader = XLSX.utils.sheet_to_json(template.Sheets['박스'], {
      header: 1,
    })[0],
    iHeader = XLSX.utils.sheet_to_json(template.Sheets['품목'], {
      header: 1,
    })[0];
  async function workbook(id, who = 'merchant') {
    const wb = XLSX.read(await binary(who, url(id) + '/template?fresh=1'), {
      type: 'array',
    });
    wb.Sheets['박스'] = XLSX.utils.aoa_to_sheet([
      bHeader,
      [1, 1.2, 1, 20, 10, 10],
      [2, 2.2, 2, 30, 20, 10],
    ]);
    wb.Sheets['품목'] = XLSX.utils.aoa_to_sheet([
      iHeader,
      [1, '00001', '棉质 T恤', 2, 'PCS', 'CN', '012345', 'Cotton', '시험', ''],
      [1, '=TEXT SKU', '테스트 품목', 3, 'PCS', 'KR', '123456', '', '', ''],
      [2, 'KG-01', 'Nguyên liệu', 1.25, 'KG', 'VN', '12345678', '', '', ''],
    ]);
    return wb;
  }
  async function upload(
    who,
    id,
    wb,
    mode = 'preview',
    extra = {},
    expected = 200,
  ) {
    const form = new FormData();
    form.append(
      'file',
      new File([wb instanceof Uint8Array ? wb : write(wb)], 'packing.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    form.append('mode', mode);
    for (const [k, v] of Object.entries(extra)) form.append(k, String(v));
    if (expected === null) {
      const encoded = new Request('https://test.local', {
        method: 'POST',
        body: form,
      });
      const response = await mf.dispatchFetch('https://test.local' + url(id), {
        method: 'POST',
        headers: {
          'content-type': encoded.headers.get('content-type'),
          'oai-authenticated-user-id': users[who],
          'oai-authenticated-user-email': users[who] + '@example.test',
        },
        body: await encoded.arrayBuffer(),
      });
      return { status: response.status, data: await response.json() };
    }
    return request(who, url(id), 'POST', form, expected);
  }
  await upload('merchant', oid, template, 'preview', {}, 400);
  const wb = await workbook(oid),
    wb2 = await workbook(oid2, 'other');
  const preview = await upload('merchant', oid, wb);
  eq(preview.totals, {
    boxCount: 2,
    itemCount: 3,
    grossGrams: 3400,
    netGrams: 3000,
    volumeMm3: 8000000,
    units: { PCS: 5000, KG: 1250 },
  });
  eq(preview.document.items[0].hsCode, '012345');
  eq(preview.document.items[1].sku, '=TEXT SKU');
  eq((await request('merchant', url(oid))).current, null);
  await upload('other', oid, wb, 'preview', {}, 403);
  await upload('merchant', missing, wb, 'preview', {}, 400);
  for (const mutate of [
    (w) => {
      w.Sheets['박스'].A3.v = 1;
    },
    (w) => {
      w.Sheets['박스'].C2.v = 9;
    },
    (w) => {
      w.Sheets['품목'].D2.v = 0;
    },
    (w) => {
      w.Sheets['품목'].D2.v = 1.5;
    },
    (w) => {
      w.Sheets['품목'].E2.v = 'UNKNOWN';
    },
    (w) => {
      w.Sheets['품목'].G2.v = '123';
    },
    (w) => {
      w.Sheets['품목'].D2 = { t: 'n', v: 2, f: '1+1' };
    },
    (w) => {
      w.Sheets['작성안내'].B2 = { t: 'n', v: 1, f: '1' };
    },
    (w) => {
      XLSX.utils.book_append_sheet(
        w,
        XLSX.utils.aoa_to_sheet([['extra']]),
        '추가시트',
      );
    },
  ]) {
    const bad = XLSX.read(write(wb), { type: 'array' });
    mutate(bad);
    await upload('merchant', oid, bad, 'preview', {}, 400);
  }
  await upload('merchant', oid, new Uint8Array([1, 2, 3]), 'preview', {}, 413);
  const initialId = uuid();
  await upload('merchant', oid, wb, 'save', {
    requestId: initialId,
    revision: '',
  });
  await upload('merchant', oid, wb, 'save', {
    requestId: initialId,
    revision: '',
  });
  let current = await request('merchant', url(oid));
  eq(current.history.length, 1);
  eq(current.current.id, initialId);
  eq('sourceKey' in current.current, false);
  eq(current.warnings.length, 0);
  eq(await binary('merchant', url(oid) + '/' + initialId), write(wb));
  await request('other', url(oid) + '/' + initialId, 'GET', undefined, 403);
  const edited = XLSX.read(write(wb), { type: 'array' });
  edited.Sheets['박스'].B2.v = 1.3;
  await upload(
    'merchant',
    oid,
    edited,
    'save',
    { requestId: uuid(), revision: initialId },
    400,
  );
  await upload(
    'merchant',
    oid,
    edited,
    'save',
    { requestId: uuid(), revision: 'stale', reason: '수정' },
    409,
  );
  const secondId = uuid();
  await upload('merchant', oid, edited, 'save', {
    requestId: secondId,
    revision: initialId,
    reason: '실측 중량 정정',
  });
  current = await request('merchant', url(oid));
  eq(current.history.length, 2);
  eq(current.current.grossGrams, 3500);
  eq(
    current.warnings.some((w) => w.includes('접수 중량')),
    true,
  );
  const reloaded = XLSX.read(await binary('merchant', url(oid) + '/template'), {
    type: 'array',
  });
  eq(reloaded.Sheets['박스'].B2.v, 1.3);
  eq((await request('merchant', '/api/orders/' + oid)).order.weight, 3.4);
  await upload('other', oid2, wb2, 'save', { requestId: uuid(), revision: '' });
  const selection = { scope: 'flight', flightId: fid, orderIds: [] };
  await request(
    'merchant',
    '/api/packing-exports/preview',
    'POST',
    selection,
    403,
  );
  await request('driver', '/api/packing-exports', 'GET', undefined, 403);
  let pack = await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    selection,
  );
  eq(pack.canExport, false);
  eq(pack.missing.length, 1);
  const payload = (p) => ({
    ...p.selection,
    requestId: uuid(),
    flightRevision: p.flightRevision,
    rows: p.rows.map((r) => ({
      id: r.id,
      revision: r.revision,
      lastMutation: r.lastMutation,
    })),
  });
  await request('admin', '/api/packing-exports', 'POST', payload(pack), 409);
  pack = await request('admin', '/api/packing-exports/preview', 'POST', {
    scope: 'selected',
    flightId: fid,
    orderIds: [oid, oid2],
  });
  eq(pack.canExport, true);
  eq(pack.totals.grossGrams, 6900);
  eq(pack.totals.units, { PCS: 10000, KG: 2500 });
  await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    { scope: 'selected', orderIds: [oid, oid] },
    400,
  );
  const oldPreview = pack;
  await upload('merchant', oid, wb, 'save', {
    requestId: uuid(),
    revision: secondId,
    reason: '시험 수정',
  });
  await request(
    'admin',
    '/api/packing-exports',
    'POST',
    payload(oldPreview),
    409,
  );
  pack = await request('admin', '/api/packing-exports/preview', 'POST', {
    scope: 'selected',
    flightId: fid,
    orderIds: [oid, oid2],
  });
  const exportRequest = payload(pack),
    result = await request(
      'admin',
      '/api/packing-exports',
      'POST',
      exportRequest,
    );
  eq(
    (await request('admin', '/api/packing-exports', 'POST', exportRequest)).id,
    result.id,
  );
  await request(
    'admin',
    '/api/packing-exports',
    'POST',
    { ...exportRequest, flightRevision: 'other' },
    409,
  );
  await request(
    'merchant',
    '/api/packing-exports/' + result.id,
    'GET',
    undefined,
    403,
  );
  await request(
    null,
    '/api/packing-exports/' + result.id,
    'GET',
    undefined,
    401,
  );
  const exportBytes = await binary(
      'admin',
      '/api/packing-exports/' + result.id,
    ),
    out = XLSX.read(exportBytes.slice(), { type: 'array' });
  eq(out.SheetNames, ['취합요약', '운송장별', '박스별', '품목별']);
  const shipmentRows = XLSX.utils.sheet_to_json(out.Sheets['운송장별'], {
      header: 1,
    }),
    itemRows = XLSX.utils.sheet_to_json(out.Sheets['품목별'], { header: 1 }),
    boxRows = XLSX.utils.sheet_to_json(out.Sheets['박스별'], { header: 1 });
  eq(shipmentRows.length, 3);
  eq(itemRows.length, 7);
  eq(boxRows.length, 5);
  eq(
    shipmentRows.slice(1).reduce((n, r) => n + r[9], 0),
    6.8,
  );
  eq(itemRows[1][11], '012345');
  eq(
    Object.values(out.Sheets['품목별']).some(
      (c) => c?.t === 's' && c.v === '=TEXT SKU' && !c.f,
    ),
    true,
  );
  eq(
    itemRows[0].some((h) => /운송료|지급액|단가/.test(h)),
    false,
  );
  current = await request('merchant', url(oid));
  await upload('merchant', oid, edited, 'save', {
    requestId: uuid(),
    revision: current.current.id,
    reason: '취합 후 중량 정정',
  });
  eq(await binary('admin', '/api/packing-exports/' + result.id), exportBytes);
  // A flight-wide preview becomes stale if a new order joins, even before its packing is uploaded.
  await request('merchant', '/api/orders/' + missing, 'PATCH', {
    action: 'cancel',
    reason: '시험 취소',
  });
  pack = await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    selection,
  );
  eq(pack.canExport, true);
  const newcomer = await order();
  await request('admin', '/api/packing-exports', 'POST', payload(pack), 409);
  await request('merchant', '/api/orders/' + newcomer, 'PATCH', {
    action: 'cancel',
    reason: '시험 취소',
  });
  await upload(
    'merchant',
    missing,
    await workbook(missing),
    'preview',
    {},
    409,
  );
  const otherFlight = (
    await request('admin', '/api/flights', 'POST', {
      ...schedule,
      requestId: uuid(),
      code: 'PACK999',
    })
  ).id;
  const noFlight = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
    })
  ).id;
  await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    { scope: 'selected', orderIds: [oid, noFlight] },
    409,
  );
  await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    { scope: 'selected', flightId: otherFlight, orderIds: [oid] },
    409,
  );
  // Warehouse closure still allows packing submission before flight departure.
  await request('admin', '/api/orders/' + oid, 'PATCH', {
    action: 'assign',
    driverId: driver,
  });
  const token = (await request('merchant', '/api/orders/' + oid)).order.qrToken;
  const detail = (who) => request(who, '/api/orders/' + oid);
  eq((await request('merchant', '/api/orders/' + missing)).handover.packing, {
    state: 'missing',
  });
  eq('packing' in (await detail('driver')).handover, false);
  const scan = (stage, parcel, expected = 200) =>
    request(
      stage === 'pickup' ? 'driver' : 'admin',
      '/api/scan',
      'POST',
      {
        code: `DBM:${token}:${parcel}`,
        stage,
        hubId: hub,
      },
      expected,
    );
  await scan('receive', 2, 400);
  await scan('pickup', 2);
  eq((await scan('pickup', 2)).duplicate, true);
  eq((await detail('driver')).handover, {
    state: 'checked',
    awaitingPickup: [1],
    awaitingReceipt: [2],
  });
  await scan('receive', 2);
  eq((await scan('receive', 2)).duplicate, true);
  const partial = await detail('admin');
  eq(partial.order.status, 'assigned');
  eq(partial.handover, {
    state: 'checked',
    awaitingPickup: [1],
    awaitingReceipt: [],
    packing: {
      state: 'checked',
      grossGrams: 3500,
      receivedGrams: 2200,
      differenceGrams: 100,
    },
  });
  await scan('pickup', 1);
  await scan('receive', 1);
  const complete = await detail('merchant');
  eq(complete.order.weight, 3.4);
  eq(complete.order.fee, partial.order.fee);
  eq(complete.order.status, 'received');
  eq(complete.handover, {
    state: 'checked',
    awaitingPickup: [],
    awaitingReceipt: [],
    packing: {
      state: 'checked',
      grossGrams: 3500,
      receivedGrams: 3500,
      differenceGrams: 100,
    },
  });
  eq((await request('merchant', url(oid))).canEdit, true);
  await request('admin', `/api/flights/${fid}/master`, 'POST', {
    flightRevision: (await flight()).revision,
    revision: '',
    masterNumber: '180-99990000',
    stage: 'departed',
    occurredAt: utc(-0.1),
    location: 'ICN',
  });
  eq((await request('merchant', url(oid))).canEdit, false);
  eq((await request('admin', url(oid))).canEdit, true);
  await upload('merchant', oid, wb, 'preview', {}, 409);
  pack = await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    selection,
  );
  eq(pack.masterNumber, '180-99990000');
  eq((await request('admin', '/api/packing-exports?flightId=' + fid)).total, 1);
  const bucket = await mf.getR2Bucket('FILES');
  eq(
    (await bucket.list({ prefix: 'consolidated-packing/' })).objects.length,
    1,
  );
  await testPackingEdges({
    request,
    db,
    bucket,
    upload,
    eq,
    binary,
    wb,
    oid,
    fid,
    write,
    payload,
  });
  return checks;
}
