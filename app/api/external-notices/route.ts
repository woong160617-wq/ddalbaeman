import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  externalNotices,
  updateExternalNotice,
} from '@/server/services/integrations/notices';
export async function GET(r: Request) {
  return respond(
    async () =>
      externalNotices(
        await actor('GET /api/external-notices'),
        new URL(r.url).searchParams,
      ),
    'GET /api/external-notices',
  );
}
export async function PATCH(r: Request) {
  return respond(
    async () =>
      updateExternalNotice(
        await actor('PATCH /api/external-notices'),
        await body(r),
      ),
    'PATCH /api/external-notices',
  );
}
