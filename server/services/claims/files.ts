import type { Member } from '@/domain/types';
import { ensure, uuid } from '@/domain/validation';
import { checkOrigin } from '@/server/http';
import { database, files, first, id, now, statement } from '@/server/db';
import { claimAccess } from './access';
export async function uploadClaimFile(m: Member, key: string, r: Request) {
  const c = await claimAccess(m, key);
  ensure(
    ['open', 'investigating'].includes(c.status),
    '진행 중인 클레임에 증빙을 추가하세요.',
    409,
  );
  checkOrigin(r);
  ensure(
    r.body && r.headers.get('content-type')?.startsWith('multipart/form-data'),
    '파일을 선택하세요.',
  );
  const reader = r.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const n = await reader.read();
    if (n.done) break;
    size += n.value.length;
    if (size > 5 * 1024 * 1024 + 50000) {
      await reader.cancel();
      ensure(false, '증빙은 5MB 이하로 올리세요.', 413);
    }
    chunks.push(n.value);
  }
  const bytes = new Uint8Array(size);
  let p = 0;
  for (const ch of chunks) {
    bytes.set(ch, p);
    p += ch.length;
  }
  const form = await new Request(r.url, {
      method: 'POST',
      headers: { 'content-type': r.headers.get('content-type')! },
      body: bytes,
    }).formData(),
    f = form.get('file');
  ensure(
    f instanceof File && f.size > 0 && f.size <= 5 * 1024 * 1024,
    '5MB 이하 PDF·JPG·PNG를 선택하세요.',
  );
  const content = new Uint8Array(await f.arrayBuffer()),
    start = (v: number[]) => v.every((n, i) => content[i] === n),
    ext = f.name.split('.').pop()?.toLowerCase();
  const mime =
    ext === 'pdf' && start([37, 80, 68, 70])
      ? 'application/pdf'
      : ext === 'png' && start([137, 80, 78, 71, 13, 10, 26, 10])
        ? 'image/png'
        : ['jpg', 'jpeg'].includes(ext || '') && start([255, 216, 255])
          ? 'image/jpeg'
          : '';
  ensure(mime, '파일 내용과 형식을 확인하세요.');
  const fid = id(),
    storageKey = 'claims/' + key + '/' + fid,
    filename = Array.from(f.name)
      .map((c) => (c.charCodeAt(0) < 32 || c === '/' || c === '\\' ? '_' : c))
      .join('')
      .slice(0, 150);
  await files().put(storageKey, content, {
    httpMetadata: { contentType: mime },
  });
  try {
    const result = await database().batch([
      statement(
        "INSERT INTO claim_files(id,claimId,filename,storageKey,size,mime,createdAt) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM shipment_claims WHERE id=? AND status IN ('open','investigating')) AND (SELECT count(*) FROM claim_files WHERE claimId=?)<20",
        fid,
        key,
        filename,
        storageKey,
        f.size,
        mime,
        now(),
        key,
        key,
      ),
    ]);
    ensure(
      result[0].meta.changes === 1,
      '첨부 한도(20개) 또는 클레임 상태를 확인하세요.',
      409,
    );
  } catch (e) {
    if (
      !(await first(
        'SELECT id FROM claim_files WHERE storageKey=?',
        storageKey,
      ))
    )
      await files().delete(storageKey);
    else return { id: fid };
    throw e;
  }
  return { id: fid };
}
export async function claimFile(m: Member, key: string, fileId: string) {
  await claimAccess(m, key);
  const f = await first<{ storageKey: string; filename: string; mime: string }>(
    'SELECT * FROM claim_files WHERE id=? AND claimId=?',
    uuid(fileId),
    key,
  );
  ensure(f, '증빙을 찾을 수 없습니다.', 404);
  const blob = await files().get(f.storageKey);
  ensure(blob, '파일을 찾을 수 없습니다.', 404);
  return new Response(blob.body, {
    headers: {
      'Content-Type': f.mime,
      'Content-Disposition':
        "attachment; filename*=UTF-8''" + encodeURIComponent(f.filename),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
