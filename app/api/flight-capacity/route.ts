import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { capacityReport } from '@/server/services/capacity/query';
import { saveCapacity } from '@/server/services/capacity/manage';
export async function GET(r: Request) {
  return respond(
    async () =>
      capacityReport(
        await actor('GET /api/flight-capacity'),
        new URL(r.url).searchParams,
      ),
    'GET /api/flight-capacity',
  );
}
export async function POST(r: Request) {
  return respond(
    async () =>
      saveCapacity(await actor('POST /api/flight-capacity'), await body(r)),
    'POST /api/flight-capacity',
  );
}
