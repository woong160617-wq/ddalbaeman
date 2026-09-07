import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { bulkRole } from '@/server/services/bulk/access';
import { packingUpload } from '@/server/services/packing/files';
import { inspectWorkbook } from '@/server/services/mappings/workbook';
import { text } from '@/domain/validation';
export async function POST(r: Request) {
  return respond(async () => {
    bulkRole(await actor('POST /api/mappings/inspect'));
    const u = await packingUpload(r);
    return inspectWorkbook(
      u.bytes,
      text(u.form.get('sheetName') || '', '시트 이름',31,false),
      Number(u.form.get('headerRow') || 1),
    ).inspection;
  }, 'POST /api/mappings/inspect');
}
