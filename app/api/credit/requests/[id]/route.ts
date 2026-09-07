import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { handleCreditRequest } from '@/server/services/credit/manage';
export async function POST(r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      handleCreditRequest(await actor(), (await c.params).id, await body(r)),
    'POST /api/credit/requests/[id]',
  );
}
