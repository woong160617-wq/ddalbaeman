import type { Member } from '@/domain/types';
import { first } from '@/server/db';
import { ensure } from '@/domain/validation';
export async function auditReplay(
  m: Member,
  id: string,
  subjectId: string,
  action: string,
  record: string,
) {
  const row = await first<{
    subjectId: string;
    action: string;
    record: string;
    actorId: string;
  }>('SELECT * FROM integration_audit WHERE id=?', id);
  if (!row) return false;
  ensure(
    row.subjectId === subjectId &&
      row.action === action &&
      row.record === record &&
      row.actorId === m.id,
    '다른 처리 이력에 사용한 요청입니다.',
    409,
  );
  return true;
}
