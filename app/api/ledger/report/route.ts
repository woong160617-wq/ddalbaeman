import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { ledgerReport } from '@/server/services/ledger/report';
export async function GET(r: Request) {
  return respond(
    async () => ledgerReport(await actor(), new URL(r.url).searchParams),
    'GET /api/ledger/report',
  );
}
