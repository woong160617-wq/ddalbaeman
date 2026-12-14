import type { Member } from '@/domain/types';
import { ensure, text, uuid } from '@/domain/validation';
import { packingTotals, packingWarnings } from '@/domain/packing/validation';
import { database, files, first, now, statement } from '@/server/db';
import { packingOrder, canEditPacking, editableGuard } from './access';
import { currentPacking, type StoredPackingRevision } from './queries';
import { packingUpload, digest, workbookResponse } from './files';
import { parseWorkbook, templateWorkbook, xlsxMime } from './workbook';
export async function packingTemplate(
  member: Member,
  orderId: string,
  fresh = false,
  lane = '',
) {
  const order = await packingOrder(member, orderId),
    current = fresh || lane ? null : await currentPacking(orderId);
  return workbookResponse(
    templateWorkbook(
      order,
      current ? JSON.parse(current.documentJson) : null,
      lane,
    ) as BodyInit,
    `packing-${lane ? lane + '-' : ''}${order.reference}.xlsx`,
  );
}
export async function uploadPacking(
  member: Member,
  orderId: string,
  request: Request,
) {
  const order = await packingOrder(member, orderId),
    upload = await packingUpload(request),
    mode = upload.form.get('mode');
  ensure(
    mode === 'preview' || mode === 'save',
    '패킹 확인 또는 저장 작업을 선택하세요.',
  );
  const document = parseWorkbook(upload.bytes, order),
    totals = packingTotals(document),
    warnings = packingWarnings(document, order.weight);
  if (mode === 'preview') {
    ensure(
      await canEditPacking(member, orderId),
      '콘솔 확정·취소·배송 완료 또는 항편 출발로 패킹 수정이 제한되었습니다. 콘솔 확정 건은 관리자에게 편성 재개를 요청하세요.',
      409,
    );
    return { document, totals, warnings };
  }
  const requestId = uuid(upload.form.get('requestId')),
    expected = text(upload.form.get('revision') ?? '', '패킹 버전', 50, false),
    reason = text(upload.form.get('reason') ?? '', '수정 사유', 500, false),
    sourceHash = await digest(upload.bytes);
  const prior = await first<StoredPackingRevision>(
    'SELECT * FROM packing_revisions WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.orderId === orderId &&
        prior.sourceHash === sourceHash &&
        prior.reason === reason,
      '다른 패킹에 사용한 요청 번호입니다.',
      409,
    );
    return { id: prior.id };
  }
  ensure(
    await canEditPacking(member, orderId),
    '콘솔 확정·취소·배송 완료 또는 항편 출발로 패킹 수정이 제한되었습니다. 콘솔 확정 건은 관리자에게 편성 재개를 요청하세요.',
    409,
  );
  const current = await currentPacking(orderId);
  ensure(
    (current?.id || '') === expected,
    '다른 사용자가 패킹을 변경했습니다. 최신 파일을 확인하세요.',
    409,
  );
  if (current) ensure(reason.length > 0, '패킹 수정 사유를 입력하세요.');
  const documentJson = JSON.stringify(document);
  ensure(
    documentJson.length <= 400000,
    '패킹 내용이 너무 큽니다. 품목별 설명을 줄여 주세요.',
    413,
  );
  const stamp = now(),
    sourceKey = `packing-forms/${orderId}/${requestId}.xlsx`;
  // Independent object keys prevent concurrent retries from deleting another request's saved source.
  const objectKey = sourceKey.replace('.xlsx', `-${crypto.randomUUID()}.xlsx`);
  await files().put(objectKey, upload.bytes, {
    httpMetadata: { contentType: xlsxMime },
  });
  try {
    const r = await database().batch([
      statement(
        `INSERT INTO packing_revisions(id,orderId,documentJson,sourceName,sourceKey,sourceSize,sourceHash,boxCount,itemCount,grossGrams,netGrams,volumeMm3,unitsJson,createdBy,actorName,createdAt,reason) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT revision FROM packings WHERE orderId=?),'')=? AND EXISTS(SELECT 1 FROM orders o WHERE o.id=? AND o.lastMutation=? AND ${editableGuard(member.role)})`,
        requestId,
        orderId,
        documentJson,
        upload.name,
        objectKey,
        upload.file.size,
        sourceHash,
        totals.boxCount,
        totals.itemCount,
        totals.grossGrams,
        totals.netGrams,
        totals.volumeMm3,
        JSON.stringify(totals.units),
        member.id,
        member.name,
        stamp,
        reason,
        orderId,
        expected,
        orderId,
        order.lastMutation,
      ),
      statement(
        'INSERT INTO packings(orderId,revision,createdAt,updatedAt) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM packing_revisions WHERE id=? AND sourceKey=?) ON CONFLICT(orderId) DO UPDATE SET revision=excluded.revision,updatedAt=excluded.updatedAt',
        orderId,
        requestId,
        stamp,
        stamp,
        requestId,
        objectKey,
      ),
      statement(
        "INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,'전용 패킹 저장',?,? WHERE EXISTS(SELECT 1 FROM packing_revisions WHERE id=? AND sourceKey=?)",
        crypto.randomUUID(),
        orderId,
        member.name,
        `${totals.boxCount}박스 · ${totals.itemCount}품목 · ${totals.grossGrams / 1000}kg${reason ? ' · ' + reason : ''}`,
        stamp,
        requestId,
        objectKey,
      ),
    ]);
    ensure(
      r[0].meta.changes === 1,
      '오더 또는 패킹이 변경되었습니다. 다시 확인하세요.',
      409,
    );
  } catch (e) {
    const saved = await first<StoredPackingRevision>(
      'SELECT * FROM packing_revisions WHERE id=?',
      requestId,
    );
    if (saved?.sourceKey === objectKey) return { id: requestId };
    await files().delete(objectKey);
    if (
      saved?.orderId === orderId &&
      saved.sourceHash === sourceHash &&
      saved.reason === reason
    )
      return { id: requestId };
    ensure(!saved, '다른 패킹에 사용한 요청 번호입니다.', 409);
    throw e;
  }
  return { id: requestId };
}
export async function packingOriginal(
  member: Member,
  orderId: string,
  revision: string,
) {
  await packingOrder(member, orderId);
  const row = await first<StoredPackingRevision>(
    'SELECT * FROM packing_revisions WHERE orderId=? AND id=?',
    orderId,
    revision,
  );
  ensure(row, '패킹 원본을 찾을 수 없습니다.', 404);
  const file = await files().get(row.sourceKey);
  ensure(file, '패킹 원본 파일을 찾을 수 없습니다.', 404);
  return workbookResponse(file.body, row.sourceName);
}
