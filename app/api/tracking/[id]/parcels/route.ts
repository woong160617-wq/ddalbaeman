import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { parcelProgress } from '@/server/services/parcels/query';
export async function GET(_: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      parcelProgress(
        await actor('GET /api/tracking/[id]/parcels'),
        (await c.params).id,
      ),
    'GET /api/tracking/[id]/parcels',
  );
}
