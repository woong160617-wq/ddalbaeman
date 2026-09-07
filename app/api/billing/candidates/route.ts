import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { billingCandidates } from '@/server/services/billing/queries';
export async function GET(request: Request) {
  return respond(
    async () =>
      billingCandidates(
        await actor('GET /api/billing/candidates'),
        new URL(request.url).searchParams,
      ),
    'GET /api/billing/candidates',
  );
}
