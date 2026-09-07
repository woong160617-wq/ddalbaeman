import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { listVouchers } from '@/server/services/ledger/query';
import { createVoucher } from '@/server/services/ledger/vouchers';
export async function GET(r: Request) {
  return respond(
    async () => listVouchers(await actor(), new URL(r.url).searchParams),
    'GET /api/ledger',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => createVoucher(await actor(), await body(r)),
    'POST /api/ledger',
  );
}
