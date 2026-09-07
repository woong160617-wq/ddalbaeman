import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { saveRate } from '@/server/services/flights/manage';
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      saveRate(
        await actor('POST /api/flights/[id]/rates'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/flights/[id]/rates',
  );
}
