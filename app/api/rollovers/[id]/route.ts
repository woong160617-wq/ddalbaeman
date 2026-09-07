import { actor, admin } from '@/server/auth';
import { respond } from '@/server/http';
import { all, first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(async () => {
    admin(await actor('GET /api/rollovers/[id]'));
    const id = uuid((await params).id),
      change = await first(
        'SELECT id,sourceCode,targetCode,reason,actorName,createdAt FROM route_changes WHERE id=?',
        id,
      );
    ensure(change, '이월 이력을 찾을 수 없습니다.', 404);
    return {
      change,
      items: await all(
        'SELECT reference,oldDeadline,newDeadline,sourceConsol,sourceMaster,targetMaster FROM route_change_items WHERE changeId=? ORDER BY reference',
        id,
      ),
    };
  }, 'GET /api/rollovers/[id]');
}
