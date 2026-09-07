import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { listSuppliers, saveSupplier } from '@/server/services/costs/suppliers';
export async function GET(request: Request) {
  return respond(
    async () =>
      listSuppliers(
        await actor('GET /api/costs/suppliers'),
        new URL(request.url).searchParams,
      ),
    'GET /api/costs/suppliers',
  );
}
export async function POST(request: Request) {
  return respond(
    async () =>
      saveSupplier(
        await actor('POST /api/costs/suppliers'),
        await body(request),
      ),
    'POST /api/costs/suppliers',
  );
}
