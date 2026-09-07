import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { ensure } from '@/domain/validation';
import { listCosts } from '@/server/services/costs/query';
import { previewCost } from '@/server/services/costs/preview';
import { createCost } from '@/server/services/costs/manage';
export async function GET(request: Request) {
  return respond(
    async () =>
      listCosts(
        await actor('GET /api/costs'),
        new URL(request.url).searchParams,
      ),
    'GET /api/costs',
  );
}
export async function POST(request: Request) {
  return respond(async () => {
    const member = await actor('POST /api/costs'),
      data = await body(request);
    ensure(
      data.action === 'preview' || data.action === 'create',
      '지원하지 않는 작업입니다.',
    );
    return data.action === 'preview'
      ? previewCost(member, data)
      : createCost(member, data);
  }, 'POST /api/costs');
}
