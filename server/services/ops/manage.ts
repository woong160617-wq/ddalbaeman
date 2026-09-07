import type { Member } from '@/domain/types';
import type { Metric } from '@/domain/ops';
import { metricSummary } from '@/domain/ops';
import { admin } from '@/server/auth';
import { all, first, database, statement, now } from '@/server/db';
import { text, uuid, ensure, number } from '@/domain/validation';
export async function opsOverview(member: Member, p: URLSearchParams) {
  admin(member);
  const hours = number(Number(p.get('hours') || 24), '조회 시간', 1, 336, true);
  const since = new Date(Date.now() - hours * 3600000)
    .toISOString()
    .slice(0, 13);
  const [metrics, checks, monitor, counts] = await Promise.all([
    all<Metric>('SELECT * FROM ops_metrics WHERE hour>=? ORDER BY hour', since),
    all(
      'SELECT id,kind,outcome,detail,actorName,createdAt FROM ops_checks ORDER BY createdAt DESC LIMIT 30',
    ),
    first<{ lastChecked: string }>(
      'SELECT lastChecked FROM monitor_state WHERE id=?',
      'default',
    ),
    first(`SELECT (SELECT count(*) FROM orders) orders,(SELECT count(*) FROM customers) customers,
      (SELECT count(*) FROM members WHERE active=1) members`),
  ]);
  return {
    summary: metricSummary(metrics),
    routes: [...new Set(metrics.map((r) => r.route))].map((route) => ({
      route,
      ...metricSummary(metrics.filter((r) => r.route === route)),
    })),
    checks,
    counts,
    lastMonitor: monitor?.lastChecked || null,
    schedule: 'not_configured',
    backup: 'provider_unverified',
    checkedAt: now(),
    retentionDays: 14,
  };
}
export async function runOpsCheck(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const key = uuid(data.requestId),
    kind = text(data.kind, '점검 종류'),
    note = text(data.note ?? '', '점검 메모', 1000, false);
  ensure(
    ['integrity', 'backup_restore'].includes(kind),
    '점검 종류를 확인하세요.',
  );
  const outcome =
    kind === 'backup_restore' ? text(data.outcome, '점검 결과') : 'system';
  ensure(
    (kind === 'integrity' ? ['system'] : ['passed', 'failed']).includes(outcome),
    '점검 결과를 확인하세요.',
  );
  if (kind === 'backup_restore')
    ensure(note.length >= 10, '실제 확인한 백업 또는 복구 근거를 입력하세요.');
  const hash = JSON.stringify([member.id, kind, outcome, note]);
  const prior = await first<{ requestHash: string }>(
    'SELECT requestHash FROM ops_checks WHERE id=?',
    key,
  );
  if (prior) {
    ensure(prior.requestHash === hash, '이미 사용된 요청 번호입니다.', 409);
    return { id: key };
  }
  let result = outcome,
    detail = note;
  if (kind === 'integrity') {
    const [fk, invalid] = await Promise.all([
      all('PRAGMA foreign_key_check'),
      first<{ n: number }>(
        `SELECT count(*) n FROM orders WHERE pickedCount>boxes OR receivedCount>pickedCount OR receivedCount<0 OR pickedCount<0`,
      ),
    ]);
    result = !fk.length && !invalid?.n ? 'passed' : 'failed';
    detail = JSON.stringify({
      foreignKeyIssues: fk.length,
      parcelCountIssues: invalid?.n || 0,
      scope: 'database',
      note,
    });
  }
  await database().batch([
    statement(
      'INSERT INTO ops_checks(id,kind,outcome,detail,actorId,actorName,createdAt,requestHash) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
      key,
      kind,
      result,
      detail,
      member.id,
      member.name,
      now(),
      hash,
    ),
  ]);
  const saved = await first<{ requestHash: string }>(
    'SELECT requestHash FROM ops_checks WHERE id=?',
    key,
  );
  ensure(saved?.requestHash === hash, '이미 사용된 요청 번호입니다.', 409);
  return { id: key };
}
