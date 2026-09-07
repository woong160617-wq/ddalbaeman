import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { creditOverview } from '@/server/services/credit/query';
import { saveCreditAccount } from '@/server/services/credit/manage';
export async function GET(r: Request) {
  return respond(
    async () => creditOverview(await actor(), new URL(r.url).searchParams),
    'GET /api/credit',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => saveCreditAccount(await actor(), await body(r)),
    'POST /api/credit',
  );
}
