import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { registrationList } from '@/server/services/registration/review';
export async function GET(request: Request) {
  return respond(
    async () =>
      registrationList(
        await actor('GET /api/registrations'),
        new URL(request.url).searchParams,
      ),
    'GET /api/registrations',
  );
}
