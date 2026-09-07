import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { staffOverview, setStaff } from '@/server/services/staff/manage';
export async function GET(r: Request) {
  return respond(
    async () =>
      staffOverview(await actor('GET /api/staff'), new URL(r.url).searchParams),
    'GET /api/staff',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => setStaff(await actor('POST /api/staff'), await body(r)),
    'POST /api/staff',
  );
}
