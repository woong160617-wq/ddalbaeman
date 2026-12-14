import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { packingTemplate } from '@/server/services/packing/manage';
export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    return await packingTemplate(
      await actor('GET /api/orders/[id]/packing/template'),
      (await ctx.params).id,
      new URL(request.url).searchParams.get('fresh') === '1',
      new URL(request.url).searchParams.get('lane') || '',
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/orders/[id]/packing/template');
  }
}
