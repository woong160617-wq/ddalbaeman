import type { Member } from '@/domain/types';
import { parseScale } from '@/domain/hardware/validation';
import { ensure, uuid, number } from '@/domain/validation';
import { all, first, statement, now } from '@/server/db';
import { hardwareOwner, hardwareProfile } from './profiles';
import { waybillOrder } from '../waybills/manage';
export async function hardwareRecords(m: Member, q: URLSearchParams) {
  const owner = await hardwareOwner(m, q.get('ownerId')),
    page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true);
  return {
    rows: await all(
      'SELECT id,profileId,kind,record,actorName,createdAt FROM hardware_events WHERE ownerId=? ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?',
      owner,
      page * 30,
    ),
  };
}
export async function recordScale(m: Member, v: Record<string, unknown>) {
  const p = await hardwareProfile(m, v.profileId, v.profileRevision),
    key = uuid(v.requestId),
    orderId = v.orderId ? uuid(v.orderId) : '';
  ensure(p.kind === 'scale', '저울을 선택하세요.');
  if (orderId) await waybillOrder(m, orderId);
  const reading = parseScale(v.raw, p.config, p.adapter === 'manual');
  ensure(
    reading.stable && v.confirmed === true,
    '안정된 표시 중량을 직접 확인하세요.',
  );
  if (p.adapter !== 'manual')
    ensure(p.config.compatible, '저울 통신 형식을 먼저 확인하세요.', 409);
  const record = JSON.stringify({
      profileName: p.name,
      profileRevision: p.revision,
      adapter: p.adapter,
      orderId,
      ...reading,
      source: 'operator_confirmed',
    }),
    prior = await first<{ record: string; actorId: string }>(
      'SELECT * FROM hardware_events WHERE id=?',
      key,
    );
  if (prior) {
    ensure(
      prior.record === record && prior.actorId === m.id,
      '다른 계근 기록에 사용한 요청입니다.',
      409,
    );
    return { id: key, ...reading };
  }
  try {
    await statement(
      "INSERT INTO hardware_events(id,ownerId,profileId,kind,record,actorId,actorName,createdAt) VALUES(?,?,?,'reading',?,?,?,?)",
      key,
      p.ownerId,
      p.id,
      record,
      m.id,
      m.name,
      now(),
    ).run();
  } catch (e) {
    const saved = await first<{ record: string; actorId: string }>(
      'SELECT * FROM hardware_events WHERE id=?',
      key,
    );
    if (!saved || saved.record !== record || saved.actorId !== m.id) throw e;
  }
  return { id: key, ...reading };
}
