import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { listConsols } from '@/server/services/consols/query';
import { createConsol } from '@/server/services/consols/manage';
export async function GET(r: Request) {
  return respond(
    async () =>
      listConsols(await actor('GET /api/consols'), new URL(r.url).searchParams),
    'GET /api/consols',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => createConsol(await actor('POST /api/consols'), await body(r)),
    'POST /api/consols',
  );
}
