import type { Member } from '@/domain/types';
import type { PrintJob } from '@/domain/hardware/types';
import { ensure, text, uuid, number } from '@/domain/validation';
import { all, first, database, statement, now } from '@/server/db';
import { hardwareOwner, hardwareProfile } from './profiles';
import { waybillDetail, waybillOrder } from '../waybills/manage';
type StoredJob = PrintJob & {
  ownerId: string;
  actorId: string;
  waybillRevision: string;
  lastMutation: string;
  profileSnapshot: string;
};
export async function printJobs(m: Member, q: URLSearchParams) {
  const owner = await hardwareOwner(m, q.get('ownerId')),
    page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true);
  return {
    rows: await all<PrintJob>(
      'SELECT id,orderId,profileId,profileRevision,status,revision,reference,copies,createdAt,updatedAt,note FROM hardware_prints WHERE ownerId=? ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?',
      owner,
      page * 30,
    ),
  };
}
export async function preparePrint(m: Member, v: Record<string, unknown>) {
  const key = uuid(v.requestId),
    orderId = uuid(v.orderId),
    copies = number(v.copies, '출력 매수', 1, 2, true),
    existing = await first<StoredJob>(
      'SELECT * FROM hardware_prints WHERE id=?',
      key,
    );
  if (existing) {
    await waybillOrder(m, existing.orderId);
    ensure(
      existing.actorId === m.id &&
        existing.orderId === orderId &&
        existing.profileId === v.profileId &&
        existing.profileRevision === v.profileRevision &&
        existing.waybillRevision === v.waybillRevision &&
        existing.lastMutation === v.lastMutation &&
        existing.copies === copies,
      '다른 출력 작업에 사용한 요청입니다.',
      409,
    );
    return { job: existing };
  }
  const p = await hardwareProfile(m, v.profileId, v.profileRevision),
    w = await waybillDetail(m, orderId);
  ensure(p.kind === 'printer', '프린터를 선택하세요.');
  ensure(
    w.status !== 'cancelled' &&
      (w.revision || w.legacy) &&
      w.revision === v.waybillRevision &&
      w.lastMutation === v.lastMutation,
    'B/L이 변경되었거나 발행되지 않았습니다. 다시 확인하세요.',
    409,
  );
  const stamp = now();
  try {
    await statement(
      "INSERT INTO hardware_prints(id,ownerId,orderId,profileId,profileRevision,profileSnapshot,waybillRevision,lastMutation,reference,copies,status,revision,createdAt,updatedAt,note,actorId) VALUES(?,?,?,?,?,?,?,?,?,?,'prepared',?,?,?,'',?)",
      key,
      p.ownerId,
      orderId,
      p.id,
      p.revision,
      JSON.stringify(p),
      w.revision,
      w.lastMutation,
      w.reference,
      copies,
      key,
      stamp,
      stamp,
      m.id,
    ).run();
  } catch (e) {
    const saved = await first<StoredJob>(
      'SELECT * FROM hardware_prints WHERE id=?',
      key,
    );
    if (!saved) throw e;
    ensure(
      saved.actorId === m.id &&
        saved.orderId === orderId &&
        saved.profileId === p.id &&
        saved.profileRevision === p.revision &&
        saved.waybillRevision === w.revision &&
        saved.lastMutation === w.lastMutation &&
        saved.copies === copies,
      '다른 출력 작업에 사용한 요청입니다.',
      409,
    );
  }
  return {
    job: await first<StoredJob>(
      'SELECT * FROM hardware_prints WHERE id=?',
      key,
    ),
  };
}
export async function updatePrint(m: Member, v: Record<string, unknown>) {
  const key = uuid(v.id),
    revision = uuid(v.requestId),
    status = text(v.status, '출력 상태'),
    note = text(v.note || '', '출력 메모', 500, false),
    p = await first<StoredJob>('SELECT * FROM hardware_prints WHERE id=?', key);
  ensure(p, '출력 기록을 찾을 수 없습니다.', 404);
  await waybillOrder(m, p.orderId);
  ensure(
    m.role === 'admin' || p.ownerId === m.partnerId,
    '다른 업체의 출력 기록입니다.',
    403,
  );
  ensure(
    ['sent', 'uncertain', 'confirmed'].includes(status),
    '출력 상태를 확인하세요.',
  );
  if (status === 'confirmed')
    ensure(v.confirmed === true, '실제 출력물을 확인하세요.');
  const record = JSON.stringify({
    jobId: key,
    status,
    note,
    source: 'operator_reported',
  });
  const replay = async () => {
    const e = await first<{ record: string; actorId: string }>(
      'SELECT * FROM hardware_events WHERE id=?',
      revision,
    );
    if (!e) return false;
    ensure(
      e.record === record && e.actorId === m.id,
      '다른 출력 상태에 사용한 요청입니다.',
      409,
    );
    return true;
  };
  if (await replay()) return { revision };
  try {
    ensure(
      p.status !== 'confirmed' &&
        p.revision === v.revision &&
        (status !== 'sent' || p.status === 'prepared'),
      '출력 상태가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    const stamp = now(),
      r = await database().batch([
        statement(
          'UPDATE hardware_prints SET status=?,revision=?,updatedAt=?,note=? WHERE id=? AND revision=? AND status=?',
          status,
          revision,
          stamp,
          note,
          key,
          p.revision,
          p.status,
        ),
        statement(
          "INSERT INTO hardware_events(id,ownerId,profileId,kind,record,actorId,actorName,createdAt) SELECT ?,?,?,'print',?,?,?,? WHERE EXISTS(SELECT 1 FROM hardware_prints WHERE id=? AND revision=?)",
          revision,
          p.ownerId,
          p.profileId,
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
      '출력 상태가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    return { revision };
  } catch (e) {
    if (await replay()) return { revision };
    throw e;
  }
}
