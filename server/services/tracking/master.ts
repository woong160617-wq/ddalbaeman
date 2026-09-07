import type { Member } from '@/domain/types';
import type { FlightMaster } from '@/domain/tracking';
import { masterStages } from '@/domain/tracking';
import { ensure, text, date } from '@/domain/validation';
import { admin } from '@/server/auth';
import { all, database, first, id, now, statement } from '@/server/db';
import { visibleFlight, flightAudit } from '../flights/access';
export async function masterDetail(member: Member, flightId: string) {
  await visibleFlight(member, flightId);
  if (member.role !== 'admin')
    ensure(
      await first(
        `SELECT o.id FROM shipment_flights b JOIN orders o ON o.id=b.orderId LEFT JOIN deliveries d ON d.orderId=o.id WHERE b.flightId=? AND ${member.role === 'merchant' ? 'o.merchantId=?' : '(o.driverId=? OR d.driverId=?)'} LIMIT 1`,
        flightId,
        member.partnerId,
        ...(member.role === 'driver' ? [member.partnerId] : []),
      ),
      '연결된 운송 건의 마스터만 확인할 수 있습니다.',
      403,
    );
  const [master, events] = await Promise.all([
    first<FlightMaster>(
      'SELECT * FROM flight_masters WHERE flightId=?',
      flightId,
    ),
    all(
      'SELECT * FROM master_events WHERE flightId=? ORDER BY occurredAt DESC,createdAt DESC',
      flightId,
    ),
  ]);
  return { master, events };
}
export async function saveMaster(
  member: Member,
  flightId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const flight = await visibleFlight(member, flightId),
    previous = await first<FlightMaster>(
      'SELECT * FROM flight_masters WHERE flightId=?',
      flightId,
    );
  ensure(
    flight.revision === data.flightRevision &&
      (previous?.revision || '') === (data.revision || ''),
    '항편 또는 마스터가 변경되었습니다. 최신 기록을 확인하세요.',
    409,
  );
  const masterNumber = text(data.masterNumber, '마스터 번호', 40).toUpperCase(),
    stage = text(data.stage, '운송 단계'),
    occurredAt = date(data.occurredAt, '실제 처리시간'),
    location = text(data.location, '처리 위치', 200),
    note = text(data.note ?? '', '처리 내용', 1000, false),
    trackingUrl = text(data.trackingUrl ?? '', '운송사 조회 링크', 1000, false);
  ensure(
    /^[A-Z0-9][A-Z0-9 -]{4,39}$/.test(masterNumber),
    '마스터 번호는 영문·숫자·공백·하이픈 5~40자로 입력하세요.',
  );
  ensure(
    masterStages.some((s) => s.value === stage),
    '마스터 처리 단계를 선택하세요.',
  );
  ensure(
    occurredAt <= now(),
    '실제 처리시간은 현재 이후로 입력할 수 없습니다.',
  );
  if (trackingUrl) {
    let url: URL | undefined;
    try {
      url = new URL(trackingUrl);
    } catch {}
    ensure(
      url && url.protocol === 'https:' && !url.username && !url.password,
      '운송사 조회 링크는 HTTPS 주소를 입력하세요.',
    );
  }
  if (previous) {
    ensure(
      masterStages.findIndex((s) => s.value === stage) >=
        masterStages.findIndex((s) => s.value === previous.stage) &&
        occurredAt >= previous.occurredAt,
      '처리 단계를 되돌리거나 이전 시각으로 기록할 수 없습니다.',
      409,
    );
    if (previous.masterNumber !== masterNumber)
      ensure(
        previous.stage === 'registered' && stage === 'registered',
        '출발 이후의 마스터 번호는 변경할 수 없습니다.',
        409,
      );
  }
  if (stage !== 'registered')
    ensure(
      flight.status !== 'cancelled',
      '취소된 항편은 운송 진행을 기록할 수 없습니다.',
      409,
    );
  const revision = id(),
    stamp = now();
  const r = await database().batch([
    statement(
      "UPDATE flights SET status=CASE WHEN ?='registered' THEN status ELSE 'departed' END,revision=?,updatedAt=? WHERE id=? AND revision=?",
      stage,
      revision,
      stamp,
      flightId,
      flight.revision,
    ),
    statement(
      `INSERT INTO flight_masters(flightId,masterNumber,trackingUrl,stage,occurredAt,location,note,revision,createdAt,updatedAt) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?) ON CONFLICT(flightId) DO UPDATE SET masterNumber=excluded.masterNumber,trackingUrl=excluded.trackingUrl,stage=excluded.stage,occurredAt=excluded.occurredAt,location=excluded.location,note=excluded.note,revision=excluded.revision,updatedAt=excluded.updatedAt`,
      flightId,
      masterNumber,
      trackingUrl,
      stage,
      occurredAt,
      location,
      note,
      revision,
      stamp,
      stamp,
      flightId,
      revision,
    ),
    statement(
      'INSERT INTO master_events(id,flightId,masterNumber,stage,occurredAt,location,note,actorName,createdAt) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM flight_masters WHERE flightId=? AND revision=?)',
      id(),
      flightId,
      masterNumber,
      stage,
      occurredAt,
      location,
      note,
      member.name,
      stamp,
      flightId,
      revision,
    ),
    flightAudit(
      member,
      flightId,
      '마스터 트래킹 기록',
      `${masterNumber} · ${stage} · ${location}`,
      revision,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '다른 사용자가 항편을 변경했습니다. 새로고침하세요.',
    409,
  );
  return { id: flightId };
}
