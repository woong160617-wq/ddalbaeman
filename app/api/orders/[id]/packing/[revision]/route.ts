import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { packingOriginal } from '@/server/services/packing/manage';
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string; revision: string }> },
) {
  try {
    const p = await ctx.params;
    return await packingOriginal(
      await actor('GET /api/orders/[id]/packing/[revision]'),
      p.id,
      p.revision,
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/orders/[id]/packing/[revision]');
  }
}
