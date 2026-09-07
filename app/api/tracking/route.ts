import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { listTracking } from '@/server/services/tracking/queries';
export async function GET(request: Request) {
  return respond(
    async () =>
      listTracking(
        await actor('GET /api/tracking'),
        new URL(request.url).searchParams,
      ),
    'GET /api/tracking',
  );
}
