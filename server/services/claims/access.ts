import type { Member } from '@/domain/types';
import type { ShipmentClaim } from '@/domain/claims';
import { first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
import { trackingAccess } from '../tracking/access';
export async function claimAccess(m: Member, key: string) {
  const c = await first<ShipmentClaim>(
    'SELECT * FROM shipment_claims WHERE id=?',
    uuid(key),
  );
  ensure(c, '클레임을 찾을 수 없습니다.', 404);
  await trackingAccess(m, c.orderId);
  return c;
}
