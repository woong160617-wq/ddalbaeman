import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { waybillDetail, saveWaybill } from '@/server/services/waybills/manage';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return respond(
    async () =>
      waybillDetail(
        await actor('GET /api/orders/[id]/waybill'),
        (await context.params).id,
      ),
    'GET /api/orders/[id]/waybill',
  );
}
export async function POST(request: Request, context: Context) {
  return respond(
    async () =>
      saveWaybill(
        await actor('POST /api/orders/[id]/waybill'),
        (await context.params).id,
        await body(request),
      ),
    'POST /api/orders/[id]/waybill',
  );
}
