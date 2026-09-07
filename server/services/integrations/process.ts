import type { Member } from '@/domain/types';
import type { ExternalEvent } from '@/domain/integrations/types';
import { ensure, text, uuid, AppError } from '@/domain/validation';
import { admin } from '@/server/auth';
import { all, first, database, statement, id, now } from '@/server/db';
import { getProvider } from './providers';
import { auditReplay } from './audit-replay';
async function apply(m: Member, e: ExternalEvent) {
  const revision = id(),
    stamp = now();
  try {
    await getProvider(e.providerId);
    ensure(
      e.attempts < 20,
      '재처리 20회에 도달했습니다. 원인을 확인하고 자료를 정정하세요.',
      409,
    );
    const targets = await all<{ id: string }>(
      e.refType === 'order'
        ? "SELECT id FROM orders WHERE reference=? AND status<>'cancelled' LIMIT 2"
        : 'SELECT flightId id FROM flight_masters WHERE masterNumber=? LIMIT 2',
      e.reference,
    );
    ensure(
      targets.length === 1,
      targets.length
        ? '같은 마스터가 여러 항편에 있습니다. 마스터 등록을 확인하세요.'
        : '등록된 운송장·마스터와 일치하지 않습니다. 등록 후 재처리하세요.',
      409,
    );
    const target = targets[0].id;
    const targetGuard =
      e.refType === 'order'
        ? "EXISTS(SELECT 1 FROM orders WHERE id=? AND reference=? AND status<>'cancelled')"
        : 'EXISTS(SELECT 1 FROM flight_masters WHERE flightId=? AND masterNumber=?) AND (SELECT COUNT(*) FROM flight_masters fm WHERE fm.masterNumber=external_events.reference)=1';
    const companySql =
      e.refType === 'order'
        ? "SELECT DISTINCT o.merchantId,o.merchantName FROM orders o WHERE o.id=? AND o.status<>'cancelled'"
        : "SELECT DISTINCT o.merchantId,o.merchantName FROM shipment_flights s JOIN orders o ON o.id=s.orderId WHERE s.flightId=? AND o.status<>'cancelled'";
    const r = await database().batch([
      statement(
        `UPDATE external_events SET status='applied',targetId=?,error='',attempts=MIN(attempts+1,20),revision=?,updatedAt=? WHERE id=? AND revision=? AND status IN ('pending','failed') AND ${targetGuard} AND EXISTS(SELECT 1 FROM integration_providers WHERE id=? AND active=1)`,
        target,
        revision,
        stamp,
        e.id,
        e.revision,
        target,
        e.reference,
        e.providerId,
      ),
      statement(
        `INSERT INTO external_notices(id,eventId,merchantId,merchantName,providerName,reference,stage,occurredAt,location,note,readAt,externalStatus,channel,receipt,withdrawn,revision,createdAt) SELECT lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),?,p.merchantId,p.merchantName,?,?,?,?,?,?,'','pending','','',0,?,? FROM (${companySql}) p WHERE EXISTS(SELECT 1 FROM external_events WHERE id=? AND revision=?) ON CONFLICT(eventId,merchantId) DO NOTHING`,
        e.id,
        e.providerName,
        e.reference,
        e.stage,
        e.occurredAt,
        e.location,
        e.note,
        revision,
        stamp,
        target,
        e.id,
        revision,
      ),
      statement(
        "INSERT INTO integration_audit(id,subjectId,action,record,actorId,actorName,createdAt) SELECT ?,?,'applied',?,?,?,? WHERE EXISTS(SELECT 1 FROM external_events WHERE id=? AND revision=?)",
        revision,
        e.id,
        JSON.stringify({ targetId: target, reference: e.reference }),
        m.id,
        m.name,
        stamp,
        e.id,
        revision,
      ),
    ]);
    if (r[0].meta.changes !== 1) {
      const current = await first<ExternalEvent>(
        'SELECT * FROM external_events WHERE id=?',
        e.id,
      );
      ensure(
        current?.status === 'applied',
        '이벤트 또는 연결 대상이 변경되었습니다. 다시 확인하세요.',
        409,
      );
    }
    return { id: e.id, status: 'applied', error: '' };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const failed = id(),
      r = await database().batch([
        statement(
          "UPDATE external_events SET status='failed',error=?,attempts=MIN(attempts+1,20),revision=?,updatedAt=? WHERE id=? AND revision=? AND status IN ('pending','failed')",
          error.message,
          failed,
          stamp,
          e.id,
          e.revision,
        ),
        statement(
          "INSERT INTO integration_audit(id,subjectId,action,record,actorId,actorName,createdAt) SELECT ?,?,'failed',?,?,?,? WHERE EXISTS(SELECT 1 FROM external_events WHERE id=? AND revision=?)",
          failed,
          e.id,
          JSON.stringify({ error: error.message }),
          m.id,
          m.name,
          stamp,
          e.id,
          failed,
        ),
      ]);
    if (!r[0].meta.changes) {
      const current = await first<ExternalEvent>(
        'SELECT * FROM external_events WHERE id=?',
        e.id,
      );
      return {
        id: e.id,
        status: current?.status || 'failed',
        error: current?.error || '',
      };
    }
    return { id: e.id, status: 'failed', error: error.message };
  }
}
export async function processEvents(m: Member, v: Record<string, unknown>) {
  admin(m);
  ensure(
    Array.isArray(v.ids) &&
      v.ids.length > 0 &&
      v.ids.length <= 10 &&
      new Set(v.ids).size === v.ids.length,
    '중복 없이 1~10개 이벤트를 선택하세요.',
  );
  const results = [];
  for (const key of v.ids) {
    const e = await first<ExternalEvent>(
      'SELECT * FROM external_events WHERE id=?',
      uuid(key),
    );
    ensure(e, '이벤트를 찾을 수 없습니다.', 404);
    results.push(
      ['applied', 'dismissed'].includes(e.status)
        ? { id: e.id, status: e.status, error: e.error }
        : await apply(m, e),
    );
  }
  return { results };
}
export async function dismissEvent(m: Member, v: Record<string, unknown>) {
  admin(m);
  const key = uuid(v.id),
    old = uuid(v.revision),
    revision = uuid(v.requestId),
    reason = text(v.reason, '철회 사유', 500),
    stamp = now(),
    record = JSON.stringify({ reason });
  if (await auditReplay(m, revision, key, 'dismissed', record))
    return { id: key };
  try {
    const r = await database().batch([
      statement(
        "UPDATE external_events SET status='dismissed',error=?,revision=?,updatedAt=? WHERE id=? AND revision=? AND status<>'dismissed'",
        reason,
        revision,
        stamp,
        key,
        old,
      ),
      statement(
        'UPDATE external_notices SET withdrawn=1,revision=? WHERE eventId=? AND EXISTS(SELECT 1 FROM external_events WHERE id=? AND revision=?)',
        revision,
        key,
        key,
        revision,
      ),
      statement(
        "INSERT INTO integration_audit(id,subjectId,action,record,actorId,actorName,createdAt) SELECT ?,?,'dismissed',?,?,?,? WHERE EXISTS(SELECT 1 FROM external_events WHERE id=? AND revision=?)",
        revision,
        key,
        record,
        m.id,
        m.name,
        stamp,
        key,
        revision,
      ),
    ]);
    ensure(
      r[0].meta.changes === 1,
      '이벤트가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    return { id: key };
  } catch (e) {
    if (await auditReplay(m, revision, key, 'dismissed', record))
      return { id: key };
    throw e;
  }
}
