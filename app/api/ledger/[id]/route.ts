import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { voucherDetail } from '@/server/services/ledger/query';
import { settleVoucher } from '@/server/services/ledger/settlements';
type C = { params: Promise<{ id: string }> };
export async function GET(_r: Request, c: C) {
  return respond(
    async () => voucherDetail(await actor(), (await c.params).id),
    'GET /api/ledger/[id]',
  );
}
export async function POST(r: Request, c: C) {
  return respond(
    async () =>
      settleVoucher(await actor(), (await c.params).id, await body(r)),
    'POST /api/ledger/[id]',
  );
}
