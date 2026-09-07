import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { ensure } from '@/domain/validation';
import { costDetail } from '@/server/services/costs/query';
import { changeAllocation, voidCost } from '@/server/services/costs/manage';
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  return respond(
    async () =>
      costDetail(
        await actor('GET /api/costs/[id]'),
        (await params).id,
        new URL(request.url).searchParams.get('runId') || undefined,
      ),
    'GET /api/costs/[id]',
  );
}
export async function PATCH(request: Request, { params }: Context) {
  return respond(async () => {
    const member = await actor('PATCH /api/costs/[id]'),
      data = await body(request),
      { id } = await params;
    ensure(
      ['previewAllocation', 'allocate', 'void'].includes(String(data.action)),
      '지원하지 않는 작업입니다.',
    );
    return data.action === 'void'
      ? voidCost(member, id, data)
      : changeAllocation(member, id, data);
  }, 'PATCH /api/costs/[id]');
}
