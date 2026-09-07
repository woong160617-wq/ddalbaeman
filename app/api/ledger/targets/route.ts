import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { ledgerTargets } from '@/server/services/ledger/query';
export async function GET(r: Request) {
  return respond(
    async () => ledgerTargets(await actor(), new URL(r.url).searchParams),
    'GET /api/ledger/targets',
  );
}
