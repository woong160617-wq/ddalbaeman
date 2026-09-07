import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { opsOverview, runOpsCheck } from '@/server/services/ops/manage';
export async function GET(request: Request) {
  return respond(
    async () =>
      opsOverview(
        await actor('GET /api/ops'),
        new URL(request.url).searchParams,
      ),
    'GET /api/ops',
  );
}
export async function POST(request: Request) {
  return respond(
    async () => runOpsCheck(await actor('POST /api/ops'), await body(request)),
    'POST /api/ops',
  );
}
