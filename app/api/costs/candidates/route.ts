import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { costCandidates } from '@/server/services/costs/query';
export async function GET(request: Request) {
  return respond(
    async () =>
      costCandidates(
        await actor('GET /api/costs/candidates'),
        new URL(request.url).searchParams,
      ),
    'GET /api/costs/candidates',
  );
}
