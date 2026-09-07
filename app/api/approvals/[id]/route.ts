import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { reviewApproval } from '@/server/services/staff/manage';
export async function POST(r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () =>
      reviewApproval(
        await actor('POST /api/approvals/[id]'),
        (await c.params).id,
        await body(r),
      ),
    'POST /api/approvals/[id]',
  );
}
