import type { Member } from '@/domain/types';
import type { PackingExportRecord } from '@/domain/packing/types';
import { ensure, uuid } from '@/domain/validation';
import { admin } from '@/server/auth';
import { all, database, files, first, now, statement } from '@/server/db';
import { consolidation, parseSelection } from './consolidation';
import { consolidatedWorkbook } from './export-workbook';
import { digest, workbookResponse } from './files';
import { xlsxMime } from './workbook';
import { getMapping } from '../mappings/profiles';
type StoredExport = PackingExportRecord & {
  sourceKey: string;
  requestHash: string;
};
export async function exportPreview(
  member: Member,
  data: Record<string, unknown>,
) {
  return (await consolidation(member, parseSelection(data))).preview;
}
export async function createPackingExport(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const selection = parseSelection(data),
    requestId = uuid(data.requestId),
    requestHash = await digest(
      JSON.stringify({
        selection,
        rows: data.rows,
        flightRevision: data.flightRevision,
        ...(data.mappingId
          ? {
              mappingId: data.mappingId,
              mappingRevision: data.mappingRevision || '',
            }
          : {}),
      }),
    );
  const prior = await first<StoredExport>(
    'SELECT * FROM packing_exports WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.requestHash === requestHash,
      '다른 취합에 사용한 요청 번호입니다.',
      409,
    );
    return { id: prior.id };
  }
  const mapping = data.mappingId
    ? await getMapping(
        member,
        data.mappingId,
        'packing_export',
        'console',
        data.mappingRevision || '',
      )
    : null;
  const result = await consolidation(member, selection),
    { preview, orders } = result;
  ensure(
    preview.canExport,
    [
      ...preview.limits,
      preview.missing.length
        ? `패킹 미등록: ${preview.missing.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' · '),
    409,
  );
  ensure(
    Array.isArray(data.rows) && data.rows.length === orders.length,
    '취합 미리보기를 먼저 확인하세요.',
    409,
  );
  const supplied = new Map(
    data.rows.map((r: unknown) => {
      ensure(
        r && typeof r === 'object' && !Array.isArray(r),
        '취합 요청을 확인하세요.',
      );
      const v = r as Record<string, unknown>;
      return [v.id, v];
    }),
  );
  ensure(
    supplied.size === orders.length &&
      preview.flightRevision === (data.flightRevision || '') &&
      orders.every((o) => {
        const r = supplied.get(o.id);
        return r?.revision === o.revision && r?.lastMutation === o.lastMutation;
      }),
    '미리보기 이후 항편·오더·패킹이 변경되었습니다. 다시 취합해 주세요.',
    409,
  );
  const stamp = now(),
    sourceKey = `consolidated-packing/${requestId}-${crypto.randomUUID()}.xlsx`,
    filename = `consolidated-${result.flight?.code || 'selected'}-${stamp.slice(0, 10)}-${requestId.slice(0, 8)}.xlsx`,
    sources = orders.map((o) => ({
      id: o.id,
      revision: o.revision,
      lastMutation: o.lastMutation,
    })),
    sourcesJson = JSON.stringify(sources),
    t = preview.totals;
  const bytes = consolidatedWorkbook(result, stamp, mapping);
  await files().put(sourceKey, bytes, {
    httpMetadata: { contentType: xlsxMime },
  });
  try {
    const r = await database().batch([
      statement(
        `INSERT INTO packing_exports(id,requestHash,flightId,flightCode,masterNumber,scope,sourcesJson,orderCount,boxCount,itemCount,grossGrams,netGrams,volumeMm3,sourceKey,filename,createdBy,actorName,createdAt,mappingSnapshot)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM json_each(?) j JOIN orders o ON o.id=json_extract(j.value,'$.id') JOIN packings p ON p.orderId=o.id WHERE o.status<>'cancelled' AND o.lastMutation=json_extract(j.value,'$.lastMutation') AND p.revision=json_extract(j.value,'$.revision'))=? ${preview.selection.flightId ? 'AND EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)' : ''} ${selection.scope === 'flight' ? "AND (SELECT COUNT(*) FROM shipment_flights b JOIN orders o ON o.id=b.orderId WHERE b.flightId=? AND o.status<>'cancelled')=?" : ''} ${selection.consolId ? "AND EXISTS(SELECT 1 FROM consols WHERE id=? AND revision=? AND status<>'void')" : ''}`,
        requestId,
        requestHash,
        preview.selection.flightId || null,
        result.flight?.code || '',
        preview.masterNumber,
        selection.scope,
        sourcesJson,
        orders.length,
        t.boxCount,
        t.itemCount,
        t.grossGrams,
        t.netGrams,
        t.volumeMm3,
        sourceKey,
        filename,
        member.id,
        member.name,
        stamp,
        mapping ? JSON.stringify(mapping) : '',
        sourcesJson,
        orders.length,
        ...(preview.selection.flightId
          ? [preview.selection.flightId, preview.flightRevision]
          : []),
        ...(selection.scope === 'flight'
          ? [preview.selection.flightId, orders.length]
          : []),
        ...(selection.consolId
          ? [selection.consolId, selection.consolRevision]
          : []),
      ),
    ]);
    ensure(
      r[0].meta.changes === 1,
      '취합 도중 패킹·오더·항편이 변경되었습니다. 다시 확인하세요.',
      409,
    );
  } catch (e) {
    const saved = await first<StoredExport>(
      'SELECT * FROM packing_exports WHERE id=?',
      requestId,
    );
    if (saved?.sourceKey === sourceKey) return { id: requestId };
    await files().delete(sourceKey);
    if (saved?.requestHash === requestHash) return { id: requestId };
    ensure(!saved, '다른 취합에 사용한 요청 번호입니다.', 409);
    throw e;
  }
  return { id: requestId };
}
export async function packingExportsList(
  member: Member,
  params: URLSearchParams,
) {
  admin(member);
  const flightId = params.get('flightId'),
    page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const where = flightId ? 'WHERE flightId=?' : '',
    args = flightId ? [flightId] : [];
  const [exports, count] = await Promise.all([
    all<PackingExportRecord>(
      `SELECT id,flightId,flightCode,masterNumber,scope,orderCount,boxCount,itemCount,grossGrams,netGrams,volumeMm3,actorName,createdAt,filename FROM packing_exports ${where} ORDER BY createdAt DESC,id LIMIT 20 OFFSET ?`,
      ...args,
      page * 20,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM packing_exports ${where}`,
      ...args,
    ),
  ]);
  return { exports, total: count?.n || 0 };
}
export async function packingExportFile(member: Member, id: string) {
  admin(member);
  const record = await first<StoredExport>(
    'SELECT * FROM packing_exports WHERE id=?',
    id,
  );
  ensure(record, '취합 파일을 찾을 수 없습니다.', 404);
  const file = await files().get(record.sourceKey);
  ensure(file, '취합 파일을 찾을 수 없습니다.', 404);
  return workbookResponse(file.body, record.filename);
}
