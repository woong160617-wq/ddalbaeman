import type { Member, Order } from '@/domain/types';
import { ensure } from '@/domain/validation';
import { ownOrder } from '@/server/auth';
import { first } from '@/server/db';
export async function packingOrder(member: Member, orderId: string) {
  ensure(
    member.role !== 'driver',
    '패킹 관리는 업주와 관리자만 사용할 수 있습니다.',
    403,
  );
  const order = await first<Order>('SELECT * FROM orders WHERE id=?', orderId);
  ensure(order, '오더를 찾을 수 없습니다.', 404);
  ownOrder(member, order);
  return order;
}
export function editableGuard(role: Member['role']) {
  return `o.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM consol_items ci JOIN consols c ON c.id=ci.consolId WHERE ci.activeKey=o.id AND c.status IN ('sealed','loaded')) AND NOT EXISTS(SELECT 1 FROM deliveries d WHERE d.orderId=o.id AND d.status='delivered') ${role === 'admin' ? '' : "AND NOT EXISTS(SELECT 1 FROM shipment_flights b JOIN flights f ON f.id=b.flightId WHERE b.orderId=o.id AND f.status IN ('departed','cancelled'))"}`;
}
export async function canEditPacking(member: Member, orderId: string) {
  return !!(await first(
    `SELECT o.id FROM orders o WHERE o.id=? AND ${editableGuard(member.role)}`,
    orderId,
  ));
}
