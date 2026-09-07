import type { Member } from '@/domain/types';
import { admin } from '@/server/auth';
import { database, all, first, id, now, statement } from '@/server/db';
import { ensure, text, number, uuid } from '@/domain/validation';
import { detect, settings } from './detect';
export async function monitorList(member: Member, p: URLSearchParams) {
  admin(member);
  const config = await detect(member),
    page = number(Number(p.get('page') || 0), '페이지', 0, 10000, true),
    status = p.get('status') || 'active';
  ensure(['active', 'resolved', 'all'].includes(status), '상태를 확인하세요.');
  const where =
    status === 'active'
      ? "status<>'resolved'"
      : status === 'resolved'
        ? "status='resolved'"
        : '1=1';
  const [rows, total, counts] = await Promise.all([
    all(
      `SELECT * FROM monitor_flags WHERE ${where} ORDER BY firstSeen DESC,id LIMIT 50 OFFSET ?`,
      page * 50,
    ),
    first<{ n: number }>(`SELECT count(*) n FROM monitor_flags WHERE ${where}`),
    all('SELECT status,count(*) count FROM monitor_flags GROUP BY status'),
  ]);
  return { rows, total: total?.n || 0, counts, settings: config };
}
export async function monitorAction(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  if (data.action === 'check') return detect(member, true);
  if (data.action === 'settings') {
    const old = await settings();
    ensure(data.revision === old.revision, '설정이 변경되었습니다.', 409);
    const r = await database().batch([
      statement(
        "UPDATE monitor_state SET cutoffMinutes=?,staleHours=?,expiryHours=?,lastChecked='',revision=? WHERE id='default' AND revision=?",
        number(data.cutoffMinutes, '마감 사전 경고(분)', 5, 1440, true),
        number(data.staleHours, '이벤트 정체(시간)', 1, 720, true),
        number(data.expiryHours, '요율 사전 경고(시간)', 1, 720, true),
        id(),
        old.revision,
      ),
    ]);
    ensure(r[0].meta.changes === 1, '설정이 변경되었습니다.', 409);
    return detect(member, true);
  }
  ensure(data.action === 'ack', '지원하지 않는 작업입니다.');
  const key = text(data.id, '경고'),
    requestId = uuid(data.requestId),
    note = text(data.note, '처리 메모', 1000),
    stamp = now();
  const prior = await first<{ flagId: string; note: string }>(
    'SELECT flagId,note FROM monitor_events WHERE id=?',
    requestId,
  );
  if (prior) {
    ensure(
      prior.flagId === key && prior.note === note,
      '이미 사용된 요청 번호입니다.',
      409,
    );
    return { id: key };
  }
  const r = await database().batch([
    statement(
      "UPDATE monitor_flags SET status='ack',note=?,revision=? WHERE id=? AND revision=? AND status<>'resolved'",
      note,
      requestId,
      key,
      text(data.revision, '버전'),
    ),
    statement(
      "INSERT INTO monitor_events(id,flagId,action,note,actorName,createdAt) SELECT ?,?,'확인·처리 중',?,?,? WHERE EXISTS(SELECT 1 FROM monitor_flags WHERE id=? AND revision=?)",
      requestId,
      key,
      note,
      member.name,
      stamp,
      key,
      requestId,
    ),
  ]);
  ensure(r[0].meta.changes === 1, '경고가 변경되었습니다.', 409);
  return { id: key };
}
export async function monitorHistory(member: Member, key: string) {
  admin(member);
  return {
    rows: await all(
      'SELECT * FROM monitor_events WHERE flagId=? ORDER BY createdAt DESC LIMIT 100',
      key,
    ),
  };
}
