import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  monitorList,
  monitorAction,
  monitorHistory,
} from '@/server/services/monitor/manage';
export async function GET(r: Request) {
  return respond(async () => {
    const p = new URL(r.url).searchParams;
    const m = await actor('GET /api/monitor');
    return p.has('history')
      ? monitorHistory(m, p.get('history')!)
      : monitorList(m, p);
  }, 'GET /api/monitor');
}
export async function POST(r: Request) {
  return respond(
    async () => monitorAction(await actor('POST /api/monitor'), await body(r)),
    'POST /api/monitor',
  );
}
