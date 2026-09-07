import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import {
  recordPayment,
  reviewPayment,
} from '@/server/services/billing/payments';
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  return respond(
    async () =>
      recordPayment(
        await actor('POST /api/billing/[id]/payments'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/billing/[id]/payments',
  );
}
export async function PATCH(request: Request, context: Context) {
  return respond(
    async () =>
      reviewPayment(
        await actor('PATCH /api/billing/[id]/payments'),
        (await context.params).id,
        await body(request),
      ),
    'PATCH /api/billing/[id]/payments',
  );
}
