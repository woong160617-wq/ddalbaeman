import type { Member, Order } from '@/domain/types';
import type { Delivery } from '@/domain/tracking';
import { canRead } from '@/server/auth';
import { ensure } from '@/domain/validation';
import { first } from '@/server/db';
export type StoredDelivery = Delivery & {
  signatureKey: string;
  signatureHash: string;
  requestId: string | null;
  completedBy: string | null;
};
export async function trackingAccess(member: Member, orderId: string) {
  const order = await first<Order>('SELECT * FROM orders WHERE id=?', orderId);
  ensure(order, '오더를 찾을 수 없습니다.', 404);
  const delivery = await first<StoredDelivery>(
    'SELECT * FROM deliveries WHERE orderId=?',
    orderId,
  );
  ensure(
    canRead(member, order) ||
      (member.role === 'driver' && delivery?.driverId === member.partnerId),
    '이 배송 건에 접근할 권한이 없습니다.',
    403,
  );
  return { order, delivery };
}
export function canDeliver(member: Member, delivery: Delivery | null) {
  return (
    member.role === 'admin' ||
    (member.role === 'driver' && delivery?.driverId === member.partnerId)
  );
}
