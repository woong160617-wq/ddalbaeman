import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { recordAdjustmentPayment } from '@/server/services/remeasurements/payments';
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      recordAdjustmentPayment(
        await actor('POST /api/orders/[id]/remeasurements/payments'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/orders/[id]/remeasurements/payments',
  );
}
