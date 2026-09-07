import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { trackingDetail } from '@/server/services/tracking/queries';
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      trackingDetail(
        await actor('GET /api/tracking/[id]'),
        (await context.params).id,
      ),
    'GET /api/tracking/[id]',
  );
}
