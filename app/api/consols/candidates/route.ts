import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { consolCandidates } from '@/server/services/consols/query';
export async function GET(r: Request) {
  return respond(
    async () =>
      consolCandidates(
        await actor('GET /api/consols/candidates'),
        new URL(r.url).searchParams,
      ),
    'GET /api/consols/candidates',
  );
}
