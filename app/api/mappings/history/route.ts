import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { mappingHistory } from '@/server/services/mappings/profiles';
export async function GET(r: Request) {
  return respond(
    async () =>
      mappingHistory(
        await actor('GET /api/mappings/history'),
        new URL(r.url).searchParams,
      ),
    'GET /api/mappings/history',
  );
}
