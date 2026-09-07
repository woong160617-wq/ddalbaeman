import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
type Context = { params: Promise<{ id: string }> };
import { resolveAlert } from '@/server/services/notices/alerts';
export async function PATCH(request: Request, context: Context) {
  return respond(
    async () =>
      resolveAlert(
        await actor('PATCH /api/alerts/[id]'),
        (await context.params).id,
        await body(request),
      ),
    'PATCH /api/alerts/[id]',
  );
}
