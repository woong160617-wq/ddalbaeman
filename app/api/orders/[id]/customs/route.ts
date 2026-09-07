import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { customsDraft } from '@/server/services/customs/query';
import {
  saveCustoms,
  issueCustomsDocument,
} from '@/server/services/customs/manage';
type C = { params: Promise<{ id: string }> };
export async function GET(_r: Request, c: C) {
  return respond(
    async () => customsDraft(await actor(), (await c.params).id),
    'GET /api/orders/[id]/customs',
  );
}
export async function PUT(r: Request, c: C) {
  return respond(
    async () => saveCustoms(await actor(), (await c.params).id, await body(r)),
    'PUT /api/orders/[id]/customs',
  );
}
export async function POST(r: Request, c: C) {
  return respond(
    async () =>
      issueCustomsDocument(await actor(), (await c.params).id, await body(r)),
    'POST /api/orders/[id]/customs',
  );
}
