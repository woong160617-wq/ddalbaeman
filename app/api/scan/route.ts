import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { scanParcel } from '@/server/services/scanning';
export async function POST(request: Request) {
  return respond(
    async () => scanParcel(await actor('POST /api/scan'), await body(request)),
    'POST /api/scan',
  );
}
