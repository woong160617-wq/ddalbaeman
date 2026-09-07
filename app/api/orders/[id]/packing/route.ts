import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { packingDetail } from '@/server/services/packing/queries';
import { uploadPacking } from '@/server/services/packing/manage';
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      packingDetail(
        await actor('GET /api/orders/[id]/packing'),
        (await ctx.params).id,
      ),
    'GET /api/orders/[id]/packing',
  );
}
export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      uploadPacking(
        await actor('POST /api/orders/[id]/packing'),
        (await ctx.params).id,
        request,
      ),
    'POST /api/orders/[id]/packing',
  );
}
