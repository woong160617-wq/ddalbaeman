import { actor } from '@/server/auth';
import { body, respond } from '@/server/http';
import { ensure } from '@/domain/validation';
import {
  saveHub,
  savePartner,
  saveCustomer,
  setMemberActive,
} from '@/server/services/directory';
export async function POST(
  request: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  return respond(async () => {
    const kind = (await params).kind,
      member = await actor('POST /api/directory/' + kind),
      data = await body(request);
    switch (kind) {
      case 'hubs':
        return saveHub(member, data);
      case 'partners':
        return savePartner(member, data);
      case 'customers':
        return saveCustomer(member, data);
      case 'members':
        return setMemberActive(member, data);
      default:
        ensure(false, '찾을 수 없는 기능입니다.', 404);
    }
  }, 'POST /api/directory/[kind]');
}
