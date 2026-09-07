import { actor } from '@/server/auth';
import { respond } from '@/server/http';
import {
  previewExternalFile,
  externalTemplate,
} from '@/server/services/integrations/files';
export async function GET() {
  try {
    return externalTemplate(await actor('GET /api/integrations/files'));
  } catch (e) {
    return respond(async () => {
      throw e;
    }, 'GET /api/integrations/files');
  }
}
export async function POST(r: Request) {
  return respond(
    async () =>
      previewExternalFile(await actor('POST /api/integrations/files'), r),
    'POST /api/integrations/files',
  );
}
