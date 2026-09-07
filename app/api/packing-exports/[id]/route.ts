import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { packingExportFile } from '@/server/services/packing/exports';
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    return await packingExportFile(
      await actor('GET /api/packing-exports/[id]'),
      (await ctx.params).id,
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/packing-exports/[id]');
  }
}
