import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { listBilling } from '@/server/services/billing/queries';
import {
  createInvoice,
  savePreference,
} from '@/server/services/billing/invoices';
export async function GET(request: Request) {
  return respond(
    async () =>
      listBilling(
        await actor('GET /api/billing'),
        new URL(request.url).searchParams,
      ),
    'GET /api/billing',
  );
}
export async function POST(request: Request) {
  return respond(
    async () =>
      createInvoice(await actor('POST /api/billing'), await body(request)),
    'POST /api/billing',
  );
}
export async function PATCH(request: Request) {
  return respond(
    async () =>
      savePreference(await actor('PATCH /api/billing'), await body(request)),
    'PATCH /api/billing',
  );
}
