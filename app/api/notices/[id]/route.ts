import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
type Context = { params: Promise<{ id: string }> };
import { noticeDetail, readNotice } from '@/server/services/notices/queries';
export async function GET(_request: Request, context: Context) {
  return respond(
    async () =>
      noticeDetail(
        await actor('GET /api/notices/[id]'),
        (await context.params).id,
      ),
    'GET /api/notices/[id]',
  );
}
export async function PATCH(request: Request, context: Context) {
  return respond(async () => {
    await body(request);
    return readNotice(
      await actor('PATCH /api/notices/[id]'),
      (await context.params).id,
    );
  }, 'PATCH /api/notices/[id]');
}
