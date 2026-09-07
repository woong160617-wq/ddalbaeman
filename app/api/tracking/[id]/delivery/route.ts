import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { assignDelivery } from '@/server/services/tracking/delivery';
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      assignDelivery(
        await actor('POST /api/tracking/[id]/delivery'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/tracking/[id]/delivery',
  );
}
