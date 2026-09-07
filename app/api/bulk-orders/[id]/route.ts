import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { bulkDetail, commitBulk } from '@/server/services/bulk/manage';
export async function GET(_: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      bulkDetail(await actor('GET /api/bulk-orders/[id]'), (await c.params).id),
    'GET /api/bulk-orders/[id]',
  );
}
export async function POST(r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      commitBulk(
        await actor('POST /api/bulk-orders/[id]'),
        (await c.params).id,
        await body(r),
      ),
    'POST /api/bulk-orders/[id]',
  );
}
