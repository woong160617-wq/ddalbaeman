import {sharingError} from './sharing-error';
import { AppError, ensure } from '@/domain/validation';
import { recordMetric } from './services/ops/metrics';
import { accessContext } from './access-context';
import { redactStaff } from '@/domain/staff';
export async function respond(work: () => Promise<unknown>, route?: string) {
  return accessContext.run({ route }, async () => {
    const started = performance.now();
    let status = 200;
    try {
      const result = await work();
      return Response.json(
        // Customs services expose declared goods values, never transport rates or
        // driver pay. Reception/warehouse staff need these document values.
        /^(GET|PUT|POST) \/api\/(customs(?:\/|$)|orders\/\[id\]\/customs$)/.test(route||'')?result:redactStaff(result, accessContext.getStore()?.member),
        {
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    } catch (e) {
      e=sharingError(e)??e;
      if(String(e).includes('LEDGER_PERIOD_CLOSED')) e=new AppError('마감된 회계월은 변경할 수 없습니다. 열린 월에 조정 전표를 발행하세요.',409);
      if(String(e).includes('LEDGER_HISTORY_LOCKED')) e=new AppError('발행 이력은 수정하거나 삭제할 수 없습니다. 조정 전표를 발행하세요.',409);
      if(route?.includes('/api/ledger')&&String(e).includes('UNIQUE constraint')) e=new AppError('이미 처리한 전표·환율·마감 요청입니다. 새로고침하세요.',409);
      status = e instanceof AppError ? e.status : 500;
      if (e instanceof AppError)
        return Response.json(
          { error: e.message },
          { status: e.status, headers: { 'Cache-Control': 'no-store' } },
        );
      console.error('Request failed', {
        route: route || 'unclassified',
        status,
      });
      return Response.json(
        { error: '처리하지 못했습니다. 잠시 후 다시 시도하세요.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } },
      );
    } finally {
      if (route) {
        try {
          recordMetric(route, status, performance.now() - started);
        } catch {
          /* Observability must not change an accepted business operation. */
        }
      }
    }
  });
}
export function checkOrigin(request: Request) {
  const origin = request.headers.get('origin');
  ensure(
    !origin || origin === new URL(request.url).origin,
    '다른 사이트에서 보낸 요청입니다.',
    403,
  );
  ensure(
    request.headers.get('sec-fetch-site') !== 'cross-site',
    '다른 사이트에서 보낸 요청입니다.',
    403,
  );
}
export async function body(request: Request) {
  checkOrigin(request);
  ensure(
    Number(request.headers.get('content-length') || 0) <= 50000,
    '요청 크기가 너무 큽니다.',
    413,
  );
  const raw = await request.text();
  ensure(raw.length <= 50000, '요청 크기가 너무 큽니다.', 413);
  try {
    const data = JSON.parse(raw);
    ensure(
      data && typeof data === 'object' && !Array.isArray(data),
      '요청 형식이 올바르지 않습니다.',
    );
    return data as Record<string, unknown>;
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError('요청 형식이 올바르지 않습니다.');
  }
}
