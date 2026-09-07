import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { movementHistory } from '@/server/services/warehouse/manage';
export async function GET(r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () => movementHistory(await actor(), (await c.params).id,Number(new URL(r.url).searchParams.get('page')||0)),
    'GET /api/warehouse/history/[id]',
  );
}
