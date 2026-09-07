import { actor, ownOrder } from '@/server/auth';
import { ensure, AppError } from '@/domain/validation';
import { orderById } from '@/server/services/workspace';
import { first, files } from '@/server/db';
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const member = await actor('GET /api/files/[id]'),
      file = await first<{
        orderId: string;
        storageKey: string;
        name: string;
        contentType: string;
      }>('SELECT * FROM attachments WHERE id=?', (await params).id);
    ensure(file, '파일을 찾을 수 없습니다.', 404);
    const order = await orderById(file.orderId);
    ensure(order, '오더를 찾을 수 없습니다.', 404);
    ownOrder(member, order);
    const object = await files().get(file.storageKey);
    ensure(object, '파일을 찾을 수 없습니다.', 404);
    return new Response(object.body, {
      headers: {
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename="packing-file"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof AppError ? e.message : '파일을 불러오지 못했습니다.',
      },
      { status: e instanceof AppError ? e.status : 500 },
    );
  }
}
