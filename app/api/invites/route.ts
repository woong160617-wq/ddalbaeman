import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { createInvite, acceptInvite } from '@/server/services/invites';
export async function POST(request: Request) {
  return respond(async () => {
    const data = await body(request);
    return data.action === 'accept'
      ? acceptInvite(data)
      : createInvite(await actor('POST /api/invites'), data);
  }, 'POST /api/invites');
}
