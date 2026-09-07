import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { saveContract } from '@/server/services/contracts/manage';
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; contractId: string }> },
) {
  return respond(async () => {
    const p = await params;
    return saveContract(
      await actor('PATCH /api/flights/[id]/contracts/[contractId]'),
      p.id,
      await body(request),
      p.contractId,
    );
  }, 'PATCH /api/flights/[id]/contracts/[contractId]');
}
