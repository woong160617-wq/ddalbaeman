import type { Member } from '@/domain/types';
import type { ExternalNotice } from '@/domain/integrations/types';
import { ensure, text, uuid, number } from '@/domain/validation';
import { admin } from '@/server/auth';
import { staffTask } from '@/domain/staff';
import { auditReplay } from './audit-replay';
import { all, first, statement, database, now } from '@/server/db';
export async function externalNotices(m: Member, q: URLSearchParams) {
  ensure(m.role !== 'driver', '업체 또는 관리자 전용 알림함입니다.', 403);
  const page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true),
    merchant = m.role === 'merchant' ? m.partnerId : q.get('merchantId'),
    where = ['1=1'],
    args: unknown[] = [];
  if (m.role === 'merchant') ensure(merchant, '소속 업체를 확인하세요.', 403);
  if (merchant) {
    where.push('merchantId=?');
    args.push(merchant);
  }
  if (q.get('pending') === '1')
    where.push("externalStatus='pending' AND withdrawn=0");
  const [rows, count] = await Promise.all([
    all<ExternalNotice>(
      `SELECT * FROM external_notices WHERE ${where.join(' AND ')} ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?`,
      ...args,
      page * 30,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM external_notices WHERE ${where.join(' AND ')}`,
      ...args,
    ),
  ]);
  return {
    rows,
    total: count?.n || 0,
    canRead: m.role === 'merchant',
    canReport: m.role === 'admin' && staffTask(m, ['dispatch', 'reception']),
  };
}
export async function updateExternalNotice(
  m: Member,
  v: Record<string, unknown>,
) {
  ensure(m.role !== 'driver', '업체 또는 관리자 전용 알림함입니다.', 403);
  const key = uuid(v.id),
    row = await first<ExternalNotice>(
      'SELECT * FROM external_notices WHERE id=?',
      key,
    );
  ensure(row, '알림을 찾을 수 없습니다.', 404);
  ensure(
    m.role === 'admin' || row.merchantId === m.partnerId,
    '다른 업체의 알림입니다.',
    403,
  );
  const stamp = now();
  if (v.action === 'read') {
    ensure(
      m.role === 'merchant',
      '화주만 업체 열람을 확인할 수 있습니다.',
      403,
    );
    await statement(
      "UPDATE external_notices SET readAt=? WHERE id=? AND readAt=''",
      stamp,
      key,
    ).run();
    return { id: key };
  }
  admin(m);
  ensure(
    staffTask(m, ['dispatch', 'reception']),
    '배차·접수 담당자 또는 상급자만 전달 기록을 남길 수 있습니다.',
    403,
  );
  ensure(
    v.action === 'report' && v.confirmed === true,
    '별도 채널로 직접 전달한 사실을 확인하세요.',
  );
  ensure(!row.withdrawn, '철회된 알림은 전달 확인할 수 없습니다.', 409);
  const channel = text(v.channel, '전달 채널', 80),
    receipt = text(v.receipt, '전달 근거', 300),
    revision = uuid(v.requestId),
    record = JSON.stringify({ channel, receipt, source: 'operator_reported' }),
    prior = await first<{ record: string; subjectId: string; actorId: string }>(
      'SELECT * FROM integration_audit WHERE id=?',
      revision,
    );
  if (prior) {
    ensure(
      prior.record === record &&
        prior.subjectId === key &&
        prior.actorId === m.id,
      '다른 전달 기록에 사용한 요청입니다.',
      409,
    );
    return { id: key };
  }
  try {
    ensure(
      row.revision === v.revision && row.externalStatus === 'pending',
      '전달 상태가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    const r = await database().batch([
      statement(
        "UPDATE external_notices SET externalStatus='reported_sent',channel=?,receipt=?,revision=? WHERE id=? AND revision=? AND withdrawn=0 AND externalStatus='pending'",
        channel,
        receipt,
        revision,
        key,
        row.revision,
      ),
      statement(
        "INSERT INTO integration_audit(id,subjectId,action,record,actorId,actorName,createdAt) SELECT ?,?,'manual_delivery_report',?,?,?,? WHERE EXISTS(SELECT 1 FROM external_notices WHERE id=? AND revision=?)",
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
      '전달 상태가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    return { id: key };
  } catch (e) {
    if (await auditReplay(m, revision, key, 'manual_delivery_report', record))
      return { id: key };
    throw e;
  }
}
