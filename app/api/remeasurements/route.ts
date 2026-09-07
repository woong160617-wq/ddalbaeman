import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { measurementQueue } from '@/server/services/remeasurements/query';
export async function GET(request: Request) {
  return respond(
    async () =>
      measurementQueue(
        await actor('GET /api/remeasurements'),
        new URL(request.url).searchParams,
      ),
    'GET /api/remeasurements',
  );
}
