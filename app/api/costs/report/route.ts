import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { costReport } from '@/server/services/costs/report';
export async function GET(request: Request) {
  return respond(
    async () =>
      costReport(
        await actor('GET /api/costs/report'),
        new URL(request.url).searchParams,
      ),
    'GET /api/costs/report',
  );
}
