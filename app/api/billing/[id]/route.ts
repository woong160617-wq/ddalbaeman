import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { invoiceDetail, voidInvoice } from '@/server/services/billing/invoices';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return respond(
    async () =>
      invoiceDetail(
        await actor('GET /api/billing/[id]'),
        (await context.params).id,
      ),
    'GET /api/billing/[id]',
  );
}
export async function PATCH(request: Request, context: Context) {
  return respond(
    async () =>
      voidInvoice(
        await actor('PATCH /api/billing/[id]'),
        (await context.params).id,
        await body(request),
      ),
    'PATCH /api/billing/[id]',
  );
}
