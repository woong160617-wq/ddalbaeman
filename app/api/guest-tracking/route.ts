import { respond } from '@/server/http';
import { trackingRequest } from '@/server/services/guest-tracking/request';
import { guestTracking } from '@/server/services/guest-tracking/query';
export async function POST(request: Request) {
  const response = await respond(
    async () => guestTracking(request, await trackingRequest(request)),
    'POST /api/guest-tracking',
  );
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}
