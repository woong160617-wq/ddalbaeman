import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { processEvents } from '@/server/services/integrations/process';
export async function POST(r: Request) {
  return respond(
    async () =>
      processEvents(
        await actor('POST /api/integrations/process'),
        await body(r),
      ),
    'POST /api/integrations/process',
  );
}
