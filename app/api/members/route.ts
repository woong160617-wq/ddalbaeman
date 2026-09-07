import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { memberDirectory } from '@/server/services/registration/members';
export async function GET(request: Request) {
  return respond(
    async () =>
      memberDirectory(
        await actor('GET /api/members'),
        new URL(request.url).searchParams,
      ),
    'GET /api/members',
  );
}
