import type { Member } from '@/domain/types';
import { admin } from '@/server/auth';
import { files, first, id, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
import { checkOrigin } from '@/server/http';
import { measuredOrder } from './query';
export async function uploadEvidence(
  member: Member,
  orderId: string,
  request: Request,
) {
  admin(member);
  checkOrigin(request);
  const order = await measuredOrder(member, orderId);
  ensure(
    ['arrived', 'received'].includes(order.status),
    '창고 도착 후 실측 증빙을 올리세요.',
    409,
  );
  const name = text(
    new URL(request.url).searchParams.get('name'),
    '파일명',
    180,
  ).replace(/[\p{Cc}/\\]/gu, '_');
  const ext = name.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
  };
  ensure(ext && types[ext], 'PDF·PNG·JPG 증빙을 선택하세요.');
  const limit = 5 * 1024 * 1024;
  ensure(
    Number(request.headers.get('content-length') || 0) <= limit,
    '증빙은 파일당 5MB까지 가능합니다.',
    413,
  );
  ensure(request.body, '파일을 선택하세요.');
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      ensure(false, '증빙은 파일당 5MB까지 가능합니다.', 413);
    }
    chunks.push(value);
  }
  ensure(size > 0, '빈 파일은 첨부할 수 없습니다.');
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  const signature =
    ext === 'pdf'
      ? [37, 80, 68, 70, 45]
      : ext === 'png'
        ? [137, 80, 78, 71, 13, 10, 26, 10]
        : [255, 216, 255];
  ensure(
    signature.every((v, i) => bytes[i] === v),
    '확장자와 파일 내용이 다릅니다.',
  );
  const fileId = id(),
    storageKey = `measurements/${orderId}/${fileId}`;
  await files().put(storageKey, bytes, {
    httpMetadata: { contentType: types[ext] },
  });
  try {
    const result = await statement(
      "INSERT INTO measurement_files (id,orderId,name,size,contentType,storageKey,createdAt) SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM measurement_files WHERE orderId=?)<100 AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status IN ('arrived','received'))",
      fileId,
      orderId,
      name,
      size,
      types[ext],
      storageKey,
      now(),
      orderId,
      orderId,
    ).run();
    ensure(
      result.meta.changes === 1,
      '오더 상태가 변경되었거나 증빙 100개 한도를 초과했습니다.',
      409,
    );
  } catch (e) {
    await files().delete(storageKey);
    throw e;
  }
  return { id: fileId };
}
export async function evidenceFile(
  member: Member,
  orderId: string,
  fileId: string,
) {
  await measuredOrder(member, orderId);
  const file = await first<{
    storageKey: string;
    contentType: string;
    name: string;
  }>(
    'SELECT * FROM measurement_files WHERE id=? AND orderId=?',
    uuid(fileId),
    orderId,
  );
  ensure(file, '증빙을 찾을 수 없습니다.', 404);
  const object = await files().get(file.storageKey);
  ensure(object, '증빙을 찾을 수 없습니다.', 404);
  return new Response(object.body, {
    headers: {
      'Content-Type': file.contentType,
      'Content-Disposition': `attachment; filename="evidence"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
