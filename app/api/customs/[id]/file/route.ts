import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import { customsDocument } from '@/server/services/customs/query';
import { customsWorkbook } from '@/server/services/customs/workbook';
import { workbookResponse } from '@/server/services/packing/files';
export async function GET(r: Request, c: { params: Promise<{ id: string }> }) {
  try {
    const key = (await c.params).id,
      { document } = await customsDocument(
        await actor('GET /api/customs/[id]/file'),
        key,
      );
    if (new URL(r.url).searchParams.get('format') === 'json')
      return new Response(JSON.stringify(document, null, 2), {
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': `attachment; filename="customs-${key}.json"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    return workbookResponse(
      customsWorkbook(document) as BodyInit,
      'customs-' + key + '.xlsx',
    );
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/customs/[id]/file');
  }
}
