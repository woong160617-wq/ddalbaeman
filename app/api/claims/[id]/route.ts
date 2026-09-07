import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { updateClaim } from '@/server/services/claims/manage';
import { claimDetail } from '@/server/services/claims/query';
export async function GET(_: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      claimDetail(await actor('GET /api/claims/[id]'), (await c.params).id),
    'GET /api/claims/[id]',
  );
}
export async function POST(r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      updateClaim(
        await actor('POST /api/claims/[id]'),
        (await c.params).id,
        await body(r),
      ),
    'POST /api/claims/[id]',
  );
}
