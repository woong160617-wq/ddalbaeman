import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { stocktakeDetail } from '@/server/services/warehouse/query';
import {
  scanStocktake,
  closeStocktake,
} from '@/server/services/warehouse/stocktakes';
import { ensure } from '@/domain/validation';
type C = { params: Promise<{ id: string }> };
export async function GET(_r: Request, c: C) {
  return respond(
    async () => stocktakeDetail(await actor(), (await c.params).id),
    'GET /api/warehouse/counts/[id]',
  );
}
export async function POST(r: Request, c: C) {
  return respond(async () => {
    const m = await actor(),
      d = await body(r),
      key = (await c.params).id;
    ensure(
      d.action === 'scan' || d.action === 'close',
      '실사 작업을 선택하세요.',
    );
    return d.action === 'scan'
      ? scanStocktake(m, key, d)
      : closeStocktake(m, key, d);
  }, 'POST /api/warehouse/counts/[id]');
}
