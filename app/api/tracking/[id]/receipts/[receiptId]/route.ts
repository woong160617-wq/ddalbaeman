import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { receiptProof } from '@/server/services/parcels/query';
export async function GET(
  _: Request,
  c: { params: Promise<{ id: string; receiptId: string }> },
) {
  try {
    const p = await c.params;
    return await receiptProof(
      await actor('GET /api/tracking/[id]/receipts/[receiptId]'),
      p.id,
      p.receiptId,
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/tracking/[id]/receipts/[receiptId]');
  }
}
