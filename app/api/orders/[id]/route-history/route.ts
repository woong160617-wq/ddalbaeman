import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { routeHistory } from '@/server/services/consols/query';
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      routeHistory(
        await actor('GET /api/orders/[id]/route-history'),
        (await params).id,
      ),
    'GET /api/orders/[id]/route-history',
  );
}
