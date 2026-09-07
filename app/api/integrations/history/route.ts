import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { integrationHistory } from '@/server/services/integrations/query';
export async function GET(r: Request) {
  return respond(
    async () =>
      integrationHistory(
        await actor('GET /api/integrations/history'),
        new URL(r.url).searchParams,
      ),
    'GET /api/integrations/history',
  );
}
