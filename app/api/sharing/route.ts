import { respond, body } from '@/server/http';
import { sharingView, changeSharing } from '@/server/services/sharing';
export async function GET() {
  return respond(sharingView, 'GET /api/sharing');
}
export async function POST(request: Request) {
  return respond(
    async () => changeSharing(await body(request)),
    'POST /api/sharing',
  );
}
