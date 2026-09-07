import type { Member } from '@/domain/types';
import type { ExternalEvent } from '@/domain/integrations/types';
import { externalStageLabel } from '@/domain/integrations/types';
import { admin } from '@/server/auth';
import { all, first } from '@/server/db';
import { ensure, number, uuid } from '@/domain/validation';
export async function eventList(m: Member, q: URLSearchParams) {
  admin(m);
  const page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true),
    state = q.get('status') || 'all',
    provider = q.get('providerId') || '',
    search = (q.get('q') || '').slice(0, 100);
  ensure(
    ['all', 'pending', 'failed', 'applied', 'dismissed'].includes(state),
    '이벤트 상태를 확인하세요.',
  );
  const where = [
      "instr(e.externalId||' '||e.reference||' '||e.providerName,?)>0",
    ],
    args: unknown[] = [search];
  if (state !== 'all') {
    where.push('e.status=?');
    args.push(state);
  }
  if (provider) {
    where.push('e.providerId=?');
    args.push(uuid(provider));
  }
  const [rows, count, counts] = await Promise.all([
    all<ExternalEvent>(
      `SELECT e.* FROM external_events e WHERE ${where.join(' AND ')} ORDER BY createdAt DESC,id LIMIT 50 OFFSET ?`,
      ...args,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM external_events e WHERE ${where.join(' AND ')}`,
      ...args,
    ),
    all<{ status: string; n: number }>(
      'SELECT status,COUNT(*) n FROM external_events GROUP BY status',
    ),
  ]);
  return { rows, total: count?.n || 0, counts };
}
export async function integrationHistory(m: Member, q: URLSearchParams) {
  admin(m);
  const page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true),
    subject = q.get('subjectId');
  return {
    rows: await all(
      `SELECT id,subjectId,action,record,actorName,createdAt FROM integration_audit ${subject ? 'WHERE subjectId=?' : ''} ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?`,
      ...(subject ? [uuid(subject)] : []),
      page * 30,
    ),
  };
}
export async function externalTimeline(
  orderId: string,
  flightId: string | undefined,
) {
  return all<
    Pick<
      ExternalEvent,
      | 'id'
      | 'providerName'
      | 'reference'
      | 'stage'
      | 'occurredAt'
      | 'location'
      | 'note'
      | 'source'
    >
  >(
    `SELECT id,providerName,reference,stage,occurredAt,location,note,source FROM external_events WHERE status='applied' AND ((refType='order' AND targetId=?) OR (refType='master' AND targetId=? AND reference=(SELECT masterNumber FROM flight_masters WHERE flightId=?))) ORDER BY occurredAt DESC,id LIMIT 100`,
    orderId,
    flightId || '',
    flightId || '',
  );
}
export const externalTimelineLabel = (stage: string) =>
  '외부자료 · ' + externalStageLabel(stage);
