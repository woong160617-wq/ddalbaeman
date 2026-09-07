import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { listFlights } from '@/server/services/flights/queries';
import { saveFlight } from '@/server/services/flights/manage';
export async function GET(request: Request) {
  return respond(
    async () =>
      listFlights(
        await actor('GET /api/flights'),
        new URL(request.url).searchParams,
      ),
    'GET /api/flights',
  );
}
export async function POST(request: Request) {
  return respond(
    async () =>
      saveFlight(await actor('POST /api/flights'), await body(request)),
    'POST /api/flights',
  );
}
