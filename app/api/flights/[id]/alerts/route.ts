import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
type Context = { params: Promise<{ id: string }> };
import { createAlert } from '@/server/services/notices/alerts';
export async function POST(request: Request, context: Context) {
  return respond(
    async () =>
      createAlert(
        await actor('POST /api/flights/[id]/alerts'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/flights/[id]/alerts',
  );
}
