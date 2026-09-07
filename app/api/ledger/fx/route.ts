import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { saveFx } from '@/server/services/ledger/closing';
export async function POST(r: Request) {
  return respond(
    async () => saveFx(await actor(), await body(r)),
    'POST /api/ledger/fx',
  );
}
