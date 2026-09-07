import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { listCustoms } from '@/server/services/customs/query';
export async function GET(r: Request) {
  return respond(
    async () => listCustoms(await actor(), new URL(r.url).searchParams),
    'GET /api/customs',
  );
}
