import * as XLSX from 'xlsx';

// Exercise real Worker transactions and object cleanup, with isolated fixture-only
// metadata corruption to prove oversize documents are rejected before parsing.
export async function testPackingEdges({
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
}) {
  const uuid = () => crypto.randomUUID();
  const detail = () => request('admin', `/api/orders/${oid}/packing`);
  const count = async (table) =>
    (await db.prepare(`SELECT COUNT(*) n FROM ${table}`).first()).n;
  const prefix = `packing-forms/${oid}/`;
  const before = await count('packing_revisions');
  const objects = (await bucket.list({ prefix })).objects.length;
  const original = await detail();
  const same = {
    requestId: uuid(),
    revision: original.current.id,
    reason: '동시 재전송',
  };
  const sameResults = await Promise.all([
    upload('admin', oid, wb, 'save', same),
    upload('admin', oid, wb, 'save', same),
  ]);
  eq(
    sameResults.map((r) => r.id),
    [same.requestId, same.requestId],
  );
  eq(await count('packing_revisions'), before + 1);
  eq((await bucket.list({ prefix })).objects.length, objects + 1);
  eq(
    await binary('admin', `/api/orders/${oid}/packing/${same.requestId}`),
    write(wb),
  );

  const writes = await Promise.all(
    [1, 2].map((n) =>
      upload(
        'admin',
        oid,
        wb,
        'save',
        {
          requestId: uuid(),
          revision: same.requestId,
          reason: `동시 수정 ${n}`,
        },
        null,
      ),
    ),
  );
  eq(
    writes.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  const winner = writes.find((r) => r.status === 200).data.id;
  eq((await detail()).current.id, winner);
  eq(await count('packing_revisions'), before + 2);
  eq((await bucket.list({ prefix })).objects.length, objects + 2);

  const conflictingId = uuid();
  const conflicting = await Promise.all(
    [1, 2].map((n) =>
      upload(
        'admin',
        oid,
        wb,
        'save',
        {
          requestId: conflictingId,
          revision: winner,
          reason: `같은 요청 번호 다른 내용 ${n}`,
        },
        null,
      ),
    ),
  );
  eq(
    conflicting.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  eq(await count('packing_revisions'), before + 3);
  eq((await bucket.list({ prefix })).objects.length, objects + 3);

  const selection = { scope: 'selected', flightId: fid, orderIds: [oid] };
  const preview = await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    selection,
  );
  const body = payload(preview);
  const exportsBefore = await count('packing_exports');
  const exportObjects = (await bucket.list({ prefix: 'consolidated-packing/' }))
    .objects.length;
  const exports = await Promise.all([
    request('admin', '/api/packing-exports', 'POST', body),
    request('admin', '/api/packing-exports', 'POST', body),
  ]);
  eq(
    exports.map((r) => r.id),
    [body.requestId, body.requestId],
  );
  eq(await count('packing_exports'), exportsBefore + 1);
  eq(
    (await bucket.list({ prefix: 'consolidated-packing/' })).objects.length,
    exportObjects + 1,
  );
  const file = await binary('admin', '/api/packing-exports/' + body.requestId);
  eq(
    XLSX.read(file, { type: 'array' }).Sheets['운송장별'].B2.v,
    '180-99990000',
  );

  const row = await db
    .prepare('SELECT documentJson,itemCount FROM packing_revisions WHERE id=?')
    .bind(conflictingId)
    .first();
  try {
    await db
      .prepare('UPDATE packing_revisions SET documentJson=? WHERE id=?')
      .bind('x'.repeat(2000001), conflictingId)
      .run();
    let limited = await request(
      'admin',
      '/api/packing-exports/preview',
      'POST',
      selection,
    );
    eq(limited.canExport, false);
    eq(
      limited.limits.some((s) => s.includes('너무 큽니다')),
      true,
    );
    await request(
      'admin',
      '/api/packing-exports',
      'POST',
      payload(limited),
      409,
    );
    await db
      .prepare(
        'UPDATE packing_revisions SET documentJson=?,itemCount=2001 WHERE id=?',
      )
      .bind(row.documentJson, conflictingId)
      .run();
    limited = await request(
      'admin',
      '/api/packing-exports/preview',
      'POST',
      selection,
    );
    eq(limited.canExport, false);
    eq(
      limited.limits.some((s) => s.includes('2,000행')),
      true,
    );
  } finally {
    await db
      .prepare(
        'UPDATE packing_revisions SET documentJson=?,itemCount=? WHERE id=?',
      )
      .bind(row.documentJson, row.itemCount, conflictingId)
      .run();
  }
  await request(
    'admin',
    '/api/packing-exports/preview',
    'POST',
    {
      scope: 'selected',
      orderIds: Array.from({ length: 101 }, uuid),
    },
    400,
  );
  await upload(
    'admin',
    oid,
    new Uint8Array(1024 * 1024 + 1),
    'preview',
    {},
    413,
  );
  const tooMany = XLSX.read(write(wb), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(tooMany.Sheets['품목'], { header: 1 });
  tooMany.Sheets['품목'] = XLSX.utils.aoa_to_sheet([
    rows[0],
    ...Array.from({ length: 501 }, () => rows[1]),
  ]);
  await upload('admin', oid, tooMany, 'preview', {}, 400);
  const withBlank = XLSX.read(write(wb), { type: 'array' });
  const badRow = [...rows[1]];
  badRow[3] = 0;
  withBlank.Sheets['품목'] = XLSX.utils.aoa_to_sheet([
    rows[0],
    rows[1],
    [],
    badRow,
    rows[3],
  ]);
  const bad = await upload('admin', oid, withBlank, 'preview', {}, 400);
  eq(bad.error.includes('품목 4행'), true);

  // Tamper declared ZIP expansion before the spreadsheet parser runs.
  const zip = write(wb),
    view = new DataView(zip.buffer);
  let central = -1;
  for (let i = 0; i < zip.length - 46; i++) {
    if (view.getUint32(i, true) === 0x02014b50) {
      central = i;
      break;
    }
  }
  eq(central >= 0, true);
  const expansion = view.getUint32(central + 24, true);
  view.setUint32(central + 24, 3 * 1024 * 1024 + 1, true);
  await upload('admin', oid, zip, 'preview', {}, 413);
  view.setUint32(central + 24, expansion - 1, true);
  await upload('admin', oid, zip, 'preview', {}, 400);
}
