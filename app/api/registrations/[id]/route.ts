import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { reviewRegistration } from '@/server/services/registration/review';
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      reviewRegistration(
        await actor('PATCH /api/registrations/[id]'),
        (await context.params).id,
        await body(request),
      ),
    'PATCH /api/registrations/[id]',
  );
}
