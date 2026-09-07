import { actor } from '@/server/auth';
import { checkOrigin, respond } from '@/server/http';
import { ensure } from '@/domain/validation';
import { orderById } from '@/server/services/workspace';
import { upload } from '@/server/services/attachments';
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(async () => {
    checkOrigin(request);
    const member = await actor('POST /api/orders/[id]/files'),
      order = await orderById((await params).id);
    ensure(order, '오더를 찾을 수 없습니다.', 404);
    return upload(member, order, request);
  }, 'POST /api/orders/[id]/files');
}
