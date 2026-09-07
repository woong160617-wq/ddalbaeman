import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { listNotices } from '@/server/services/notices/queries';
export async function GET(request: Request) {
  return respond(
    async () =>
      listNotices(
        await actor('GET /api/notices'),
        new URL(request.url).searchParams,
      ),
    'GET /api/notices',
  );
}
