import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { financeReport } from '@/server/services/billing/queries';
export async function GET(request: Request) {
  return respond(
    async () =>
      financeReport(
        await actor('GET /api/billing/report'),
        new URL(request.url).searchParams,
      ),
    'GET /api/billing/report',
  );
}
