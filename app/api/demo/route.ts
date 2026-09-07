import { actor } from '@/server/auth';
import { checkOrigin, respond } from '@/server/http';
import { seedDemo } from '@/server/services/demo';
export async function POST(request: Request) {
  return respond(async () => {
    checkOrigin(request);
    return seedDemo(await actor('POST /api/demo'));
  }, 'POST /api/demo');
}
