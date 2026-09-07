import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { bulkTemplate } from '@/server/services/bulk/workbook';
import { bulkRole } from '@/server/services/bulk/access';
export async function GET() {
  try {
    bulkRole(await actor('GET /api/bulk-orders/template'));
    return bulkTemplate();
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/bulk-orders/template');
  }
}
