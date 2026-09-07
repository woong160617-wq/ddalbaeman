import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { orderSummary } from '@/server/services/orders/list';
export async function GET(r: Request) {
  return respond(
    async () =>
      orderSummary(
        await actor('GET /api/orders/summary'),
        new URL(r.url).searchParams,
      ),
    'GET /api/orders/summary',
  );
}
