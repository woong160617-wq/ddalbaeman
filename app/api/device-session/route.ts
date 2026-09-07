import { actor } from '@/server/auth';
import { respond } from '@/server/http';
export async function GET() {
  return respond(async () => {
    const m = await actor('GET /api/device-session');
    return { id: m.id, role: m.role };
  }, 'GET /api/device-session');
}
