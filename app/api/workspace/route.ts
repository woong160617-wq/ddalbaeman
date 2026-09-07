import { bootstrap } from '@/server/auth';
import { respond } from '@/server/http';
import { workspace } from '@/server/services/workspace';
export async function GET(request: Request) {
  return respond(
    async () =>
      workspace(
        await bootstrap(),
        new URL(request.url).searchParams.get('compact') === '1',
      ),
    'GET /api/workspace',
  );
}
