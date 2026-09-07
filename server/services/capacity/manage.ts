import type { Member } from '@/domain/types';
import { admin } from '@/server/auth';
import { staffTask } from '@/domain/staff';
import { ensure, number, text, uuid } from '@/domain/validation';
import { database, statement, first, now } from '@/server/db';
import { getFlight } from '../consols/common';
import { capacityLimit } from './query';
export async function saveCapacity(m: Member, v: Record<string, unknown>) {
  admin(m);
  ensure(
    staffTask(m, ['dispatch']),
    '배차 담당자 또는 상급자만 적재 한도를 수정할 수 있습니다.',
    403,
  );
  const fid = uuid(v.flightId),
    revision = uuid(v.requestId),
    reason = text(v.reason, '변경 사유', 500),
    settings = {
      grams: Math.round(number(v.kg, '중량 kg', 0, 1000000) * 1000),
      volumeMm3: Math.round(number(v.cbm, '부피 CBM', 0, 100000) * 1e9),
      boxes: number(v.boxes, '박스', 0, 1000000, true),
      warningPercent: number(v.warningPercent, '경고 기준 %', 1, 100, true),
    },
    serialized = JSON.stringify(settings),
    stamp = now();
  const prior = await first<{
    flightId: string;
    settings: string;
    reason: string;
    actorId: string;
  }>('SELECT * FROM capacity_events WHERE id=?', revision);
  if (prior) {
    ensure(
      prior.flightId === fid &&
        prior.settings === serialized &&
        prior.reason === reason &&
        prior.actorId === m.id,
      '다른 적재 한도 변경에 사용한 요청입니다.',
      409,
    );
    return { revision };
  }
  try {
    await getFlight(fid);
    const old = await capacityLimit(fid);
    ensure(
      old.revision === (v.revision || ''),
      '적재 한도가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    const result = await database().batch([
      statement(
        'INSERT INTO flight_capacity(flightId,grams,volumeMm3,boxes,warningPercent,revision,updatedAt) VALUES(?,?,?,?,?,?,?) ON CONFLICT(flightId) DO UPDATE SET grams=excluded.grams,volumeMm3=excluded.volumeMm3,boxes=excluded.boxes,warningPercent=excluded.warningPercent,revision=excluded.revision,updatedAt=excluded.updatedAt WHERE flight_capacity.revision=?',
        fid,
        settings.grams,
        settings.volumeMm3,
        settings.boxes,
        settings.warningPercent,
        revision,
        stamp,
        old.revision,
      ),
      statement(
        'INSERT INTO capacity_events(id,flightId,settings,reason,actorId,actorName,createdAt) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM flight_capacity WHERE flightId=? AND revision=?)',
        revision,
        fid,
        serialized,
        reason,
        m.id,
        m.name,
        stamp,
        fid,
        revision,
      ),
    ]);
    ensure(
      result[0].meta.changes === 1,
      '적재 한도가 변경되었습니다. 다시 조회하세요.',
      409,
    );
    return { revision };
  } catch (e) {
    const saved = await first<{
      flightId: string;
      settings: string;
      reason: string;
      actorId: string;
    }>('SELECT * FROM capacity_events WHERE id=?', revision);
    if (saved) {
      ensure(
        saved.flightId === fid &&
          saved.settings === serialized &&
          saved.reason === reason &&
          saved.actorId === m.id,
        '다른 적재 한도 변경에 사용한 요청입니다.',
        409,
      );
      return { revision };
    }
    throw e;
  }
}
