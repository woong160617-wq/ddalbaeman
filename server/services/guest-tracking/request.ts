import { ensure } from '@/domain/validation';
import { checkOrigin } from '@/server/http';
export async function trackingRequest(
  request: Request,
): Promise<Record<string, unknown>> {
  checkOrigin(request);
  ensure(
    request.body &&
      (request.headers.get('content-type') || '').includes('application/json'),
    '조회 요청 형식을 확인하세요.',
  );
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const r = await reader.read();
    if (r.done) break;
    length += r.value.length;
    if (length > 512) {
      await reader.cancel();
      ensure(false, '조회 요청이 너무 큽니다.', 413);
    }
    chunks.push(r.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    ensure(false, '조회 요청 형식을 확인하세요.');
  }
  ensure(
    data && typeof data === 'object' && !Array.isArray(data),
    '조회 요청 형식을 확인하세요.',
  );
  return data as Record<string, unknown>;
}
