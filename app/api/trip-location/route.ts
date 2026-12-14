import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { tripLocations, changeLocation } from '@/server/services/trip-location';
export async function GET() {
  const r = await respond(
    async () => tripLocations(await actor('GET /api/trip-location')),
    'GET /api/trip-location',
  );
  r.headers.set('Cache-Control', 'private, no-store');
  return r;
}
export async function POST(request: Request) {
  return respond(
    async () =>
      changeLocation(
        await actor('POST /api/trip-location'),
        await body(request),
      ),
    'POST /api/trip-location',
  );
}
