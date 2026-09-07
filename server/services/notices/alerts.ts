import type { Member } from '@/domain/types';
import type { FlightAlert } from '@/domain/notices';
import { alertTypes } from '@/domain/notices';
import { ensure, text, uuid } from '@/domain/validation';
import { admin } from '@/server/auth';
import { all, database, first, id, now, statement } from '@/server/db';
import { visibleFlight, flightAudit } from '../flights/access';
import { noticeStatements } from './generate';
export async function createAlert(
  member: Member,
  flightId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const flight = await visibleFlight(member, flightId),
    key = uuid(data.requestId),
    type = text(data.type, '특이사항 종류'),
    severity = text(data.severity, '경고 수준'),
    title = text(data.title, '공문 제목', 160),
    body = text(data.body, '공문 내용', 4000);
  ensure(
    alertTypes.some((t) => t.value === type) &&
      (severity === 'warning' || severity === 'critical'),
    '특이사항 종류와 경고 수준을 선택하세요.',
  );
  const prior = await first<FlightAlert>(
    'SELECT * FROM flight_alerts WHERE id=?',
    key,
  );
  if (prior) {
    ensure(
      prior.flightId === flightId &&
        prior.title === title &&
        prior.body === body &&
        prior.severity === severity &&
        prior.type === type,
      '다른 특이사항에 사용된 요청 번호입니다.',
      409,
    );
    return { id: key };
  }
  const revision = id(),
    stamp = now();
  const r = await database().batch([
    statement(
      'UPDATE flights SET revision=?,updatedAt=? WHERE id=? AND revision=?',
      revision,
      stamp,
      flightId,
      flight.revision,
    ),
    statement(
      "INSERT INTO flight_alerts(id,flightId,type,severity,title,body,status,resolution,revision,createdBy,createdAt) SELECT ?,?,?,?,?,?,'active','',?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)",
      key,
      flightId,
      type,
      severity,
      title,
      body,
      revision,
      member.id,
      stamp,
      flightId,
      revision,
    ),
    ...noticeStatements(
      flightId,
      'issued',
      'EXISTS(SELECT 1 FROM flight_alerts WHERE id=? AND revision=?)',
      [key, revision],
      key,
    ),
    flightAudit(
      member,
      flightId,
      '특이사항 · 업체별 공문 발행',
      title,
      revision,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '항편이 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: key };
}
export async function resolveAlert(
  member: Member,
  alertId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const alert = await first<FlightAlert>(
    'SELECT * FROM flight_alerts WHERE id=?',
    alertId,
  );
  ensure(alert, '특이사항을 찾을 수 없습니다.', 404);
  const resolution = text(data.resolution, '해결 안내', 4000),
    revision = id(),
    stamp = now();
  const r = await database().batch([
    statement(
      "UPDATE flight_alerts SET status='resolved',resolution=?,revision=?,resolvedAt=? WHERE id=? AND revision=? AND status='active'",
      resolution,
      revision,
      stamp,
      alertId,
      data.revision,
    ),
    ...noticeStatements(
      alert.flightId,
      'resolved',
      'EXISTS(SELECT 1 FROM flight_alerts WHERE id=? AND revision=?)',
      [alertId, revision],
      alertId,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '이미 해결되었거나 변경된 특이사항입니다.',
    409,
  );
  return { id: alertId };
}
export async function listAlerts(member: Member, params: URLSearchParams) {
  admin(member);
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const status = params.get('status') === 'resolved' ? 'resolved' : 'active',
    flightId = params.get('flightId');
  const where = `a.status=? ${flightId ? 'AND a.flightId=?' : ''}`,
    values = [status, ...(flightId ? [flightId] : [])];
  const [alerts, count] = await Promise.all([
    all<FlightAlert>(
      `SELECT a.*,f.code flightCode,(SELECT COUNT(*) FROM company_notices WHERE alertId=a.id AND kind='issued') notices,(SELECT COUNT(*) FROM company_notices WHERE alertId=a.id AND kind='issued' AND readAt IS NULL) unread FROM flight_alerts a JOIN flights f ON f.id=a.flightId WHERE ${where} ORDER BY a.createdAt DESC,a.id LIMIT 30 OFFSET ?`,
      ...values,
      page * 30,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM flight_alerts a WHERE ${where}`,
      ...values,
    ),
  ]);
  return { alerts, total: count?.n || 0 };
}
export function cancellationNotice(
  member: Member,
  flightId: string,
  revision: string,
  note: string,
) {
  const key = id(),
    stamp = now();
  return [
    statement(
      "INSERT INTO flight_alerts(id,flightId,type,severity,title,body,status,resolution,revision,createdBy,createdAt) SELECT ?,?,'cancelled','critical','항편 운항 취소 안내',?,'active','',?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)",
      key,
      flightId,
      note ||
        '등록된 항편이 운항 취소되었습니다. 대체 일정은 운영 담당자의 후속 안내를 확인해 주세요.',
      revision,
      member.id,
      stamp,
      flightId,
      revision,
    ),
    ...noticeStatements(
      flightId,
      'issued',
      'EXISTS(SELECT 1 FROM flight_alerts WHERE id=? AND revision=?)',
      [key, revision],
      key,
    ),
  ];
}
