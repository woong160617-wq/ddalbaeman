import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { createOrder } from '@/server/services/create-order';
import { listOrders } from '@/server/services/orders/list';
export async function GET(r: Request) {
  return respond(
    async () =>
      listOrders(await actor('GET /api/orders'), new URL(r.url).searchParams),
    'GET /api/orders',
  );
}
export async function POST(request: Request) {
  return respond(
    async () =>
      createOrder(await actor('POST /api/orders'), await body(request)),
    'POST /api/orders',
  );
}
