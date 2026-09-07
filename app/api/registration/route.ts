import { respond, body } from '@/server/http';
import {
  signupState,
  applyForMembership,
} from '@/server/services/registration/applications';
export async function GET() {
  return respond(signupState, 'GET /api/registration');
}
export async function POST(request: Request) {
  return respond(
    async () => applyForMembership(await body(request)),
    'POST /api/registration',
  );
}
