import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  printJobs,
  preparePrint,
  updatePrint,
} from '@/server/services/hardware/prints';
export async function GET(r: Request) {
  return respond(
    async () =>
      printJobs(
        await actor('GET /api/hardware/prints'),
        new URL(r.url).searchParams,
      ),
    'GET /api/hardware/prints',
  );
}
export async function POST(r: Request) {
  return respond(
    async () =>
      preparePrint(await actor('POST /api/hardware/prints'), await body(r)),
    'POST /api/hardware/prints',
  );
}
export async function PATCH(r: Request) {
  return respond(
    async () =>
      updatePrint(await actor('PATCH /api/hardware/prints'), await body(r)),
    'PATCH /api/hardware/prints',
  );
}
