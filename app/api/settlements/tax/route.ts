import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { taxFile } from '@/server/services/billing/tax';
export async function POST(r: Request) {
  try {
    return await taxFile(
      await actor('POST /api/settlements/tax'),
      await body(r),
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'POST /api/settlements/tax');
  }
}
