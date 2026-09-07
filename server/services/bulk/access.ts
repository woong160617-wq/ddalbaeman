import type { Member } from '@/domain/types';
import { first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
export function bulkRole(m: Member) {
  ensure(
    m.role !== 'driver',
    '업주 또는 관리자만 일괄 접수할 수 있습니다.',
    403,
  );
}
export async function bulkAccess(m: Member, key: string) {
  bulkRole(m);
  const b = await first<{
    id: string;
    merchantId: string;
    flightId: string;
    fileHash: string;
    mappingSnapshot: string;
  }>('SELECT * FROM bulk_batches WHERE id=?', uuid(key));
  ensure(b, '접수 파일을 찾을 수 없습니다.', 404);
  ensure(
    m.role === 'admin' || m.partnerId === b.merchantId,
    '본인 업체의 접수만 조회할 수 있습니다.',
    403,
  );
  return b;
}
