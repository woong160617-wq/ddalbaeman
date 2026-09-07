import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { eventList } from '@/server/services/integrations/query';
import { ingestEvents } from '@/server/services/integrations/ingest';
import { dismissEvent } from '@/server/services/integrations/process';
export async function GET(r: Request) {
  return respond(
    async () =>
      eventList(
        await actor('GET /api/integrations/events'),
        new URL(r.url).searchParams,
      ),
    'GET /api/integrations/events',
  );
}
export async function POST(r: Request) {
  return respond(
    async () =>
      ingestEvents(await actor('POST /api/integrations/events'), await body(r)),
    'POST /api/integrations/events',
  );
}
export async function PATCH(r: Request) {
  return respond(
    async () =>
      dismissEvent(
        await actor('PATCH /api/integrations/events'),
        await body(r),
      ),
    'PATCH /api/integrations/events',
  );
}
