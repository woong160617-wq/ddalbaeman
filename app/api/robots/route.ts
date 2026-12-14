import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { robotCommand, robotSnapshot } from '@/server/services/robots';

export async function GET() {
  return respond(
    async () => robotSnapshot(await actor('GET /api/robots')),
    'GET /api/robots',
  );
}
export async function POST(request: Request) {
  return respond(
    async () =>
      robotCommand(await actor('POST /api/robots'), await body(request)),
    'POST /api/robots',
  );
}
