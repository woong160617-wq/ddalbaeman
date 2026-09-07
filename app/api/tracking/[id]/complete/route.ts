import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { completeDelivery } from '@/server/services/tracking/proof';
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      completeDelivery(
        await actor('POST /api/tracking/[id]/complete'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/tracking/[id]/complete',
  );
}
