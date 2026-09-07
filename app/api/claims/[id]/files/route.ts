import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { uploadClaimFile } from '@/server/services/claims/files';
export async function POST(r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      uploadClaimFile(
        await actor('POST /api/claims/[id]/files'),
        (await c.params).id,
        r,
      ),
    'POST /api/claims/[id]/files',
  );
}
