import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  listHardware,
  saveHardware,
} from '@/server/services/hardware/profiles';
export async function GET(r: Request) {
  return respond(
    async () =>
      listHardware(
        await actor('GET /api/hardware'),
        new URL(r.url).searchParams,
      ),
    'GET /api/hardware',
  );
}
export async function POST(r: Request) {
  return respond(
    async () => saveHardware(await actor('POST /api/hardware'), await body(r)),
    'POST /api/hardware',
  );
}
