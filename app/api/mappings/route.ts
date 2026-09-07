import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { listMappings, saveMapping } from '@/server/services/mappings/profiles';
export async function GET(r: Request) {
  return respond(
    async () =>
      listMappings(
        await actor('GET /api/mappings'),
        new URL(r.url).searchParams,
      ),
    'GET /api/mappings',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => saveMapping(await actor('POST /api/mappings'), await body(r)),
    'POST /api/mappings',
  );
}
