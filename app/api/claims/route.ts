import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { createClaim } from '@/server/services/claims/manage';
import { claimList } from '@/server/services/claims/query';
export async function GET(r: Request) {
  return respond(
    async () =>
      claimList(await actor('GET /api/claims'), new URL(r.url).searchParams),
    'GET /api/claims',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => createClaim(await actor('POST /api/claims'), await body(r)),
    'POST /api/claims',
  );
}
