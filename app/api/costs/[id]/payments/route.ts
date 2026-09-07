import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { payCost } from '@/server/services/costs/payments';
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      payCost(
        await actor('POST /api/costs/[id]/payments'),
        (await params).id,
        await body(request),
      ),
    'POST /api/costs/[id]/payments',
  );
}
