import { actor, admin } from '@/server/auth';
import { body, respond } from '@/server/http';
import { previewMove } from '@/server/services/consols/move-preview';
import { moveOrders } from '@/server/services/consols/move';
import { all, first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
export async function POST(r: Request) {
  return respond(async () => {
    const member = await actor('POST /api/rollovers');
    admin(member);
    const data = await body(r);
    ensure(
      data.action === 'preview' || data.action === 'move',
      '이월 작업을 확인하세요.',
    );
    return data.action === 'preview'
      ? previewMove(member, data)
      : moveOrders(member, data);
  }, 'POST /api/rollovers');
}
export async function GET(r: Request) {
  return respond(async () => {
    admin(await actor('GET /api/rollovers'));
    const p = new URL(r.url).searchParams,
      page = Number(p.get('page') || 0),
      fid = p.get('flightId');
    ensure(
      Number.isInteger(page) && page >= 0 && page <= 10000,
      '페이지를 확인하세요.',
    );
    const where = fid ? 'WHERE sourceFlightId=? OR targetFlightId=?' : '',
      args = fid ? [uuid(fid), uuid(fid)] : [];
    const [rows, count] = await Promise.all([
      all(
        `SELECT id,sourceCode,targetCode,reason,actorName,createdAt,(SELECT count(*) FROM route_change_items WHERE changeId=route_changes.id) orderCount FROM route_changes ${where} ORDER BY createdAt DESC,rowid DESC LIMIT 50 OFFSET ?`,
        ...args,
        page * 50,
      ),
      first<{ n: number }>(
        `SELECT count(*) n FROM route_changes ${where}`,
        ...args,
      ),
    ]);
    return { rows, total: count?.n || 0 };
  }, 'GET /api/rollovers');
}
