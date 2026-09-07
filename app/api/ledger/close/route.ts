import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { closePeriod } from '@/server/services/ledger/closing';
export async function POST(r: Request) {
  return respond(
    async () => closePeriod(await actor(), await body(r)),
    'POST /api/ledger/close',
  );
}
