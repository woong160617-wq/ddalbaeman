import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { body } from '@/server/http';
import {
  createPackingExport,
  packingExportsList,
} from '@/server/services/packing/exports';
export async function POST(request: Request) {
  return respond(
    async () =>
      createPackingExport(
        await actor('POST /api/packing-exports'),
        await body(request),
      ),
    'POST /api/packing-exports',
  );
}
export async function GET(request: Request) {
  return respond(
    async () =>
      packingExportsList(
        await actor('GET /api/packing-exports'),
        new URL(request.url).searchParams,
      ),
    'GET /api/packing-exports',
  );
}
