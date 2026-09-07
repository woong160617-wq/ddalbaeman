import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { listContracts } from '@/server/services/contracts/query';
import { saveContract } from '@/server/services/contracts/manage';
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      listContracts(
        await actor('GET /api/flights/[id]/contracts'),
        (await params).id,
        new URL(request.url).searchParams,
      ),
    'GET /api/flights/[id]/contracts',
  );
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(
    async () =>
      saveContract(
        await actor('POST /api/flights/[id]/contracts'),
        (await params).id,
        await body(request),
      ),
    'POST /api/flights/[id]/contracts',
  );
}
