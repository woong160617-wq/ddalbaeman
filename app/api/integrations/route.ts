import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  providers,
  saveProvider,
} from '@/server/services/integrations/providers';
export async function GET(r: Request) {
  return respond(
    async () =>
      providers(
        await actor('GET /api/integrations'),
        new URL(r.url).searchParams,
      ),
    'GET /api/integrations',
  );
}
export async function POST(r: Request) {
  return respond(
    async () =>
      saveProvider(await actor('POST /api/integrations'), await body(r)),
    'POST /api/integrations',
  );
}
