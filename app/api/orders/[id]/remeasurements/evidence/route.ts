import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import {
  evidenceFile,
  uploadEvidence,
} from '@/server/services/remeasurements/files';
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  return respond(
    async () =>
      uploadEvidence(
        await actor('POST /api/orders/[id]/remeasurements/evidence'),
        (await context.params).id,
        request,
      ),
    'POST /api/orders/[id]/remeasurements/evidence',
  );
}
export async function GET(request: Request, context: Context) {
  try {
    return await evidenceFile(
      await actor('GET /api/orders/[id]/remeasurements/evidence'),
      (await context.params).id,
      new URL(request.url).searchParams.get('fileId') || '',
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/orders/[id]/remeasurements/evidence');
  }
}
