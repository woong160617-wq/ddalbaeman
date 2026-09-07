import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { consolDetail } from '@/server/services/consols/query';
import { editMembers, changeStatus } from '@/server/services/consols/manage';
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, { params }: Context) {
  return respond(
    async () =>
      consolDetail(await actor('GET /api/consols/[id]'), (await params).id),
    'GET /api/consols/[id]',
  );
}
export async function PATCH(r: Request, { params }: Context) {
  return respond(async () => {
    const member = await actor('PATCH /api/consols/[id]'),
      data = await body(r),
      { id } = await params;
    return data.action === 'add' || data.action === 'remove'
      ? editMembers(member, id, data)
      : changeStatus(member, id, data);
  }, 'PATCH /api/consols/[id]');
}
