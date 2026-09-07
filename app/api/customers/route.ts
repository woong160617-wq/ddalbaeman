import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { listCustomers } from '@/server/services/orders/customers';
export async function GET(r: Request) {
  return respond(
    async () =>
      listCustomers(
        await actor('GET /api/customers'),
        new URL(r.url).searchParams,
      ),
    'GET /api/customers',
  );
}
