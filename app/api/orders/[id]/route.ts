import { actor, ownOrder } from '@/server/auth';
import { body, respond } from '@/server/http';
import { orderById } from '@/server/services/workspace';
import { orderAction } from '@/server/services/order-actions';
import { reconcileHandover, type Scan } from '@/domain/handover';
import { staffRouteAllowed } from '@/domain/staff';
import { handoverPacking } from '@/server/services/packing/queries';
import { all } from '@/server/db';
import { ensure } from '@/domain/validation';
import { attachFlights } from '@/server/services/flights/bookings';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return respond(async () => {
    const member = await actor('GET /api/orders/[id]'),
      order = await orderById((await context.params).id);
    ensure(order, '오더를 찾을 수 없습니다.', 404);
    ownOrder(member, order);
    const canViewPacking =
      member.role !== 'driver' &&
      staffRouteAllowed(member, 'GET /api/orders/[id]/packing');
    const [events, attachments, scans, packing] = await Promise.all([
      all(
        'SELECT * FROM events WHERE orderId=? ORDER BY createdAt DESC,rowid DESC',
        order.id,
      ),
      all(
        'SELECT id,orderId,name,size,contentType,createdAt FROM attachments WHERE orderId=? ORDER BY createdAt',
        order.id,
      ),
      all<Scan>('SELECT stage,parcel FROM scans WHERE orderId=?', order.id),
      canViewPacking ? handoverPacking(order.id) : undefined,
    ]);
    return {
      order: (await attachFlights(member, [order], true))[0],
      events,
      attachments,
      scans,
      handover: reconcileHandover(order, scans, packing),
    };
  }, 'GET /api/orders/[id]');
}
export async function PATCH(request: Request, context: Context) {
  return respond(async () => {
    const member = await actor('PATCH /api/orders/[id]'),
      data = await body(request),
      order = await orderById((await context.params).id);
    ensure(order, '오더를 찾을 수 없습니다.', 404);
    return orderAction(member, order, data);
  }, 'PATCH /api/orders/[id]');
}
