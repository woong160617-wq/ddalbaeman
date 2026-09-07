import { retryAfterTime } from './retry-after';
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAt: number | null = null,
  ) {
    super(message);
  }
}
export async function api<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type'))
    headers.set('Content-Type', 'application/json');
  const result = await fetch(url, {
    ...options,
    headers,
  });
  const retryAt = [429, 503].includes(result.status)
    ? retryAfterTime(
        result.headers.get('Retry-After'),
        Date.now(),
        result.headers.get('Date'),
      )
    : null;
  let data: T & { error?: string };
  try {
    data = (await result.json()) as T & { error?: string };
  } catch {
    throw new ApiError(
      result.status === 401
        ? '로그인이 필요합니다.'
        : result.status === 403
          ? '접근 권한이 없습니다.'
          : '서버 응답을 확인하지 못했습니다. 다시 시도하세요.',
      result.ok ? 502 : result.status,
      retryAt,
    );
  }
  if (!result.ok)
    throw new ApiError(
      typeof data?.error === 'string'
        ? data.error
        : '요청을 처리하지 못했습니다.',
      result.status,
      retryAt,
    );
  return data as T;
}
export const post = <T = unknown>(url: string, data: unknown) =>
  api<T>(url, { method: 'POST', body: JSON.stringify(data) });
export const patch = <T = unknown>(url: string, data: unknown) =>
  api<T>(url, { method: 'PATCH', body: JSON.stringify(data) });
export const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : '처리하지 못했습니다. 다시 시도하세요.';
