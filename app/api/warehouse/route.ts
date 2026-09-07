import { actor } from '@/server/auth';
import { respond, body } from '@/server/http';
import { warehouseOverview } from '@/server/services/warehouse/query';
import { saveBin, moveBox,locateBoxHistory } from '@/server/services/warehouse/manage';
import { startStocktake } from '@/server/services/warehouse/stocktakes';
export async function GET(r: Request) {
  return respond(
    async () => warehouseOverview(await actor(), new URL(r.url).searchParams),
    'GET /api/warehouse',
  );
}
export async function POST(r: Request) {
  return respond(async () => {
    const m = await actor(),
      d = await body(r);
    if(d.action==='history')return locateBoxHistory(m,d);
    return d.action === 'bin'
      ? saveBin(m, d)
      : d.action === 'start_count'
        ? startStocktake(m, d)
        : moveBox(m, d);
  }, 'POST /api/warehouse');
}
