import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { measurementDetail } from '@/server/services/remeasurements/query';
import { proposeMeasurement } from '@/server/services/remeasurements/propose';
import { reviewMeasurement } from '@/server/services/remeasurements/review';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return respond(
    async () =>
      measurementDetail(
        await actor('GET /api/orders/[id]/remeasurements'),
        (await context.params).id,
      ),
    'GET /api/orders/[id]/remeasurements',
  );
}
export async function POST(request: Request, context: Context) {
  return respond(
    async () =>
      proposeMeasurement(
        await actor('POST /api/orders/[id]/remeasurements'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/orders/[id]/remeasurements',
  );
}
export async function PATCH(request: Request, context: Context) {
  return respond(
    async () =>
      reviewMeasurement(
        await actor('PATCH /api/orders/[id]/remeasurements'),
        (await context.params).id,
        await body(request),
      ),
    'PATCH /api/orders/[id]/remeasurements',
  );
}
