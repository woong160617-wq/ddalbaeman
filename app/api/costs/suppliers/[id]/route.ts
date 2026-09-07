import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { saveSupplier } from '@/server/services/costs/suppliers';
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      saveSupplier(
        await actor('PATCH /api/costs/suppliers/[id]'),
        await body(request),
        (await params).id,
      ),
    'PATCH /api/costs/suppliers/[id]',
  );
}
