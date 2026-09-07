import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { listPacking } from '@/server/services/packing/queries';
export async function GET(request: Request) {
  return respond(
    async () =>
      listPacking(
        await actor('GET /api/packing'),
        new URL(request.url).searchParams,
      ),
    'GET /api/packing',
  );
}
