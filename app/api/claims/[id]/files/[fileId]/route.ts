import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { claimFile } from '@/server/services/claims/files';
export async function GET(
  _: Request,
  c: { params: Promise<{ id: string; fileId: string }> },
) {
  try {
    const p = await c.params;
    return await claimFile(
      await actor('GET /api/claims/[id]/files/[fileId]'),
      p.id,
      p.fileId,
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/claims/[id]/files/[fileId]');
  }
}
