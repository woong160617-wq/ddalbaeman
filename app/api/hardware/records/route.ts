import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import {
  hardwareRecords,
  recordScale,
} from '@/server/services/hardware/records';
export async function GET(r: Request) {
  return respond(
    async () =>
      hardwareRecords(
        await actor('GET /api/hardware/records'),
        new URL(r.url).searchParams,
      ),
    'GET /api/hardware/records',
  );
}
export async function POST(r: Request) {
  return respond(
    async () =>
      recordScale(await actor('POST /api/hardware/records'), await body(r)),
    'POST /api/hardware/records',
  );
}
