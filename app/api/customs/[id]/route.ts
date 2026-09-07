import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { customsDocument } from '@/server/services/customs/query';
export async function GET(_r: Request, c: { params: Promise<{ id: string }> }) {
  return respond(
    async () => customsDocument(await actor(), (await c.params).id),
    'GET /api/customs/[id]',
  );
}
