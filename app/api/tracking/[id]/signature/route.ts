import { actor } from '@/server/auth';
import { respond } from '@/server/http';
type Context = { params: Promise<{ id: string }> };
import { deliveryProof } from '@/server/services/tracking/proof';
export async function GET(_request: Request, context: Context) {
  try {
    return await deliveryProof(
      await actor('GET /api/tracking/[id]/signature'),
      (await context.params).id,
    );
  } catch (error) {
    return respond(async () => {
      throw error;
    }, 'GET /api/tracking/[id]/signature');
  }
}
