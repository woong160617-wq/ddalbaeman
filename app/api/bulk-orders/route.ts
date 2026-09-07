import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { previewBulk } from '@/server/services/bulk/preview';
import { bulkList } from '@/server/services/bulk/manage';
export async function GET(r: Request) {
  return respond(
    async () =>
      bulkList(
        await actor('GET /api/bulk-orders'),
        new URL(r.url).searchParams,
      ),
    'GET /api/bulk-orders',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => previewBulk(await actor('POST /api/bulk-orders'), r),
    'POST /api/bulk-orders',
  );
}
