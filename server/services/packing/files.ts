import { ensure } from '@/domain/validation';
import { checkOrigin } from '@/server/http';
import { maxPackingUpload } from './xlsx-guard';
import { xlsxMime } from './workbook';
export async function packingUpload(request: Request) {
  checkOrigin(request);
  const contentType = request.headers.get('content-type') || '';
  ensure(
    contentType.startsWith('multipart/form-data') && request.body,
    '패킹 파일을 선택하세요.',
  );
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const r = await reader.read();
    if (r.done) break;
    size += r.value.length;
    if (size > maxPackingUpload + 50000) {
      await reader.cancel();
      ensure(false, '패킹 파일은 1MB 이하로 올려 주세요.', 413);
    }
    chunks.push(r.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  let form: FormData;
  try {
    form = await new Request(request.url, {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: bytes,
    }).formData();
  } catch {
    ensure(false, '파일 업로드 형식이 올바르지 않습니다.');
  }
  const file = form.get('file');
  ensure(
    file instanceof File && file.size > 0,
    '내용이 있는 엑셀 파일을 선택하세요.',
  );
  ensure(
    file.size <= maxPackingUpload,
    '1MB 이하 엑셀 파일을 선택하세요.',
    413,
  );
  ensure(
    file.name.toLowerCase().endsWith('.xlsx'),
    '전용 .xlsx 파일을 선택하세요. PDF·사진 등은 참고 자료로 첨부할 수 있습니다.',
  );
  return {
    form,
    file,
    bytes: new Uint8Array(await file.arrayBuffer()),
    name: Array.from(file.name)
      .map((c) => (c.charCodeAt(0) < 32 || c === '/' || c === '\\' ? '_' : c))
      .join('')
      .slice(0, 180),
  };
}
export async function digest(value: Uint8Array | string) {
  const bytes =
    typeof value === 'string' ? new TextEncoder().encode(value) : value;
  const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
export function workbookResponse(bytes: BodyInit, filename: string) {
  return new Response(bytes, {
    headers: {
      'Content-Type': xlsxMime,
      'Content-Disposition': `attachment; filename="${filename.replace(/[^A-Za-z0-9_.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
