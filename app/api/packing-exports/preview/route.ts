import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { body } from '@/server/http';
import { exportPreview } from '@/server/services/packing/exports';
export async function POST(request: Request) {
  return respond(
    async () =>
      exportPreview(
        await actor('POST /api/packing-exports/preview'),
        await body(request),
      ),
    'POST /api/packing-exports/preview',
  );
}
