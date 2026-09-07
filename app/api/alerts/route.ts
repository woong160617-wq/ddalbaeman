import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { listAlerts } from '@/server/services/notices/alerts';
export async function GET(request: Request) {
  return respond(
    async () =>
      listAlerts(
        await actor('GET /api/alerts'),
        new URL(request.url).searchParams,
      ),
    'GET /api/alerts',
  );
}
