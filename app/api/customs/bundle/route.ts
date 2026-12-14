import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { bundle } from '@/server/services/customs/bundle';
export async function POST(r: Request) {
  try {
    return await bundle(await actor('POST /api/customs/bundle'), await body(r));
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'POST /api/customs/bundle');
  }
}
