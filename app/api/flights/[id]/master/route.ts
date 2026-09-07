import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
type Context = { params: Promise<{ id: string }> };
import { masterDetail, saveMaster } from '@/server/services/tracking/master';
export async function GET(_request: Request, context: Context) {
  return respond(
    async () =>
      masterDetail(
        await actor('GET /api/flights/[id]/master'),
        (await context.params).id,
      ),
    'GET /api/flights/[id]/master',
  );
}
export async function POST(request: Request, context: Context) {
  return respond(
    async () =>
      saveMaster(
        await actor('POST /api/flights/[id]/master'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/flights/[id]/master',
  );
}
