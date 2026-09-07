import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  settlementPreview,
  selfIssue,
} from '@/server/services/billing/settlements';
export async function GET(request: Request) {
  return respond(
    async () =>
      settlementPreview(
        await actor('GET /api/settlements'),
        new URL(request.url).searchParams,
      ),
    'GET /api/settlements',
  );
}
export async function POST(request: Request) {
  return respond(
    async () =>
      selfIssue(await actor('POST /api/settlements'), await body(request)),
    'POST /api/settlements',
  );
}
