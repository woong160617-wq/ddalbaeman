import type { Member, Order, Attachment } from '@/domain/types';
import { ensure } from '@/domain/validation';
import { ownOrder } from '../auth';
import { all, files, id, now, statement } from '../db';
export const maxUpload = 10 * 1024 * 1024;
const mimes: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
export async function upload(member: Member, order: Order, request: Request) {
  ownOrder(member, order);
  ensure(
    member.role !== 'driver',
    '패킹 자료는 업주 또는 관리자가 올릴 수 있습니다.',
    403,
  );
  ensure(
    !['received', 'cancelled'].includes(order.status),
    '완료 또는 취소된 오더에는 파일을 추가할 수 없습니다.',
  );
  ensure(
    request.headers.get('content-type')?.startsWith('multipart/form-data'),
    '파일 업로드 형식이 올바르지 않습니다.',
  );
  ensure(request.body, '파일을 선택하세요.');
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxUpload + 100000) {
      await reader.cancel();
      ensure(false, '파일은 10MB까지 업로드할 수 있습니다.', 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const form = await new Request(request.url, {
    method: 'POST',
    headers: { 'Content-Type': request.headers.get('content-type') || '' },
    body: bytes,
  }).formData();
  const file = form.get('file');
  ensure(
    file instanceof File && file.size > 0 && file.size <= maxUpload,
    '파일은 1바이트~10MB까지 업로드할 수 있습니다.',
  );
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  ensure(mimes[ext], 'PDF, 엑셀, CSV, JPG, PNG, WEBP 파일을 선택하세요.');
  const contents = await file.arrayBuffer();
  const sig = new Uint8Array(contents);
  const starts = (values: number[]) => values.every((v, i) => sig[i] === v);
  const valid =
    ext === 'pdf'
      ? starts([37, 80, 68, 70])
      : ['xlsx'].includes(ext)
        ? starts([80, 75, 3, 4])
        : ext === 'xls'
          ? starts([208, 207, 17, 224])
          : ['jpg', 'jpeg'].includes(ext)
            ? starts([255, 216, 255])
            : ext === 'png'
              ? starts([137, 80, 78, 71, 13, 10, 26, 10])
              : ext === 'webp'
                ? starts([82, 73, 70, 70]) &&
                  String.fromCharCode(...sig.slice(8, 12)) === 'WEBP'
                : !sig.includes(0);
  ensure(valid, '파일 내용과 확장자가 일치하지 않습니다.');
  const existing = await all<Attachment>(
    'SELECT id FROM attachments WHERE orderId=?',
    order.id,
  );
  ensure(
    existing.length < 10,
    '한 오더에 최대 10개 파일을 첨부할 수 있습니다.',
  );
  const attachmentId = id(),
    storageKey = `packing/${order.id}/${attachmentId}`,
    name = file.name.replace(/[\r\n\u0000-\u001f/\\]/g, '_').slice(0, 180);
  await files().put(storageKey, contents, {
    httpMetadata: { contentType: mimes[ext] },
  });
  try {
    const result = await statement(
      "INSERT INTO attachments (id,orderId,name,size,contentType,storageKey,createdAt) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM attachments WHERE orderId=?)<10 AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status NOT IN ('received','cancelled'))",
      attachmentId,
      order.id,
      name,
      file.size,
      mimes[ext],
      storageKey,
      now(),
      order.id,
      order.id,
    ).run();
    ensure(
      result.meta.changes === 1,
      '오더가 마감되었거나 첨부 한도를 초과했습니다.',
      409,
    );
  } catch (e) {
    await files().delete(storageKey);
    throw e;
  }
  return { id: attachmentId };
}
