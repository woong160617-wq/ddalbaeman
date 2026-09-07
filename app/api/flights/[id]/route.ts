import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { saveFlight } from '@/server/services/flights/manage';
import { flightHistory } from '@/server/services/flights/queries';
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  return respond(
    async () =>
      saveFlight(
        await actor('PATCH /api/flights/[id]'),
        await body(request),
        (await context.params).id,
      ),
    'PATCH /api/flights/[id]',
  );
}
export async function GET(_request: Request, context: Context) {
  return respond(
    async () =>
      flightHistory(
        await actor('GET /api/flights/[id]'),
        (await context.params).id,
      ),
    'GET /api/flights/[id]',
  );
}
