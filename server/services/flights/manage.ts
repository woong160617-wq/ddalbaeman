import {describeTerms} from '@/server/services/staff/describe';
import {approvedBatch} from '@/server/services/staff/approval-batch';
import type { Member } from '@/domain/types';
import type { Flight, FlightRate } from '@/domain/flights';
import {
  readWeightRules,
  validateWeightRules,
} from '@/domain/weights/validation';
import { flightZones, flightStatuses, rateUnit } from '@/domain/flights';
import { parseCurrency, toMinorUnits } from '@/domain/money';
import { ensure, text, date, uuid } from '@/domain/validation';
import { admin } from '@/server/auth';
import { database, first, id, now, statement } from '@/server/db';
import { visibleFlight, flightAudit } from './access';
import { cancellationNotice } from '../notices/alerts';
import {
  readTariffRules,
  validateTariffRules,
} from '@/domain/tariffs/validation';
function schedule(data: Record<string, unknown>) {
  const code = text(data.code, '항편명', 30).toUpperCase(),
    origin = text(data.origin, '출발 공항', 3).toUpperCase(),
    destination = text(data.destination, '도착 공항', 3).toUpperCase();
  ensure(
    /^[A-Z0-9 -]{2,30}$/.test(code) &&
      /^[A-Z]{3}$/.test(origin) &&
      /^[A-Z]{3}$/.test(destination) &&
      origin !== destination,
    '항편명과 서로 다른 공항 코드 3자리를 입력하세요.',
  );
  const departureAt = date(data.departureAt, '출발시간'),
    arrivalAt = date(data.arrivalAt, '도착시간'),
    cutoffAt = date(data.cutoffAt, '입고 마감');
  ensure(
    cutoffAt < departureAt && departureAt < arrivalAt,
    '입고 마감 → 출발 → 도착 순서로 시간을 입력하세요.',
  );
  const timezone = text(data.timezone, '시간대'),
    status = text(data.status ?? 'open', '항편 상태');
  ensure(
    flightZones.some((z) => z.value === timezone) &&
      flightStatuses.some((s) => s.value === status),
    '시간대와 항편 상태를 확인하세요.',
  );
  if (status === 'open')
    ensure(
      cutoffAt > now(),
      '접수 중 항편은 입고 마감이 현재 이후여야 합니다.',
    );
  return {
    code,
    airline: text(data.airline, '항공사', 100),
    origin,
    destination,
    departureAt,
    arrivalAt,
    cutoffAt,
    timezone,
    hubId: text(data.hubId, '입고지'),
    status,
    note: text(data.note ?? '', '항편 안내', 1000, false),
  };
}
export async function saveFlight(
  member: Member,
  data: Record<string, unknown>,
  flightId?: string,
) {
  admin(member);
  const fields = schedule(data),
    stamp = now(),
    revision = id(),
    key = flightId || uuid(data.requestId);
  ensure(
    await first('SELECT id FROM hubs WHERE id=? AND active=1', fields.hubId),
    '사용 가능한 입고지를 선택하세요.',
  );
  let commands;
  if (flightId) {
    const before = await visibleFlight(member, key);
    if (fields.status === 'open' || fields.status === 'closed')
      ensure(
        !(await first(
          "SELECT flightId FROM flight_masters WHERE flightId=? AND stage<>'registered'",
          key,
        )),
        '마스터 출발 이후에는 접수를 재개할 수 없습니다.',
        409,
      );
    ensure(
      before.revision === data.revision,
      '항편이 변경되었습니다. 새로고침하세요.',
      409,
    );
    // A used route/hub stays immutable; cutoff edits synchronize all unfinished orders in the same batch.
    const used = await first(
      'SELECT orderId FROM order_flights WHERE flightId=? UNION SELECT orderId FROM shipment_flights WHERE flightId=? LIMIT 1',
      key,
      key,
    );
    if (used)
      ensure(
        before.hubId === fields.hubId &&
          before.code === fields.code &&
          before.origin === fields.origin &&
          before.destination === fields.destination,
        '접수된 항편의 항편명·경로·입고지는 변경할 수 없습니다. 새 항편을 등록하세요.',
        409,
      );
    ensure(
      !(await first(
        "SELECT o.id FROM orders o JOIN shipment_flights b ON b.orderId=o.id WHERE b.flightId=? AND o.status NOT IN ('received','cancelled') AND o.pickupAt>=? LIMIT 1",
        key,
        fields.cutoffAt,
      )),
      '기존 오더의 픽업 준비시간보다 마감을 늦게 지정하세요.',
      409,
    );
    commands = [
      statement(
        `UPDATE flights SET ${Object.keys(fields)
          .map((k) => `${k}=?`)
          .join(
            ',',
          )},revision=?,updatedAt=? WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM hubs WHERE id=? AND active=1) AND NOT EXISTS(SELECT 1 FROM shipment_flights b JOIN orders o ON o.id=b.orderId WHERE b.flightId=flights.id AND ((o.status NOT IN ('received','cancelled') AND o.pickupAt>=?) OR flights.hubId<>? OR flights.code<>? OR flights.origin<>? OR flights.destination<>?))`,
        ...Object.values(fields),
        revision,
        stamp,
        key,
        before.revision,
        fields.hubId,
        fields.cutoffAt,
        fields.hubId,
        fields.code,
        fields.origin,
        fields.destination,
      ),
      statement(
        "UPDATE orders SET deadline=?,updatedAt=?,lastMutation=? WHERE id IN (SELECT orderId FROM shipment_flights WHERE flightId=?) AND status NOT IN ('received','cancelled') AND EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)",
        fields.cutoffAt,
        stamp,
        revision,
        key,
        key,
        revision,
      ),
      statement(
        "INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT lower(hex(randomblob(16))),id,?,'항편 변경',?,? FROM orders WHERE lastMutation=?",
        member.name,
        `${fields.code} · ${fields.status} · 입고 마감 ${fields.cutoffAt}`,
        stamp,
        revision,
      ),
      flightAudit(member, key, '항편 변경', JSON.stringify(fields), revision),
    ];
    if (before.status !== 'cancelled' && fields.status === 'cancelled')
      commands.push(...cancellationNotice(member, key, revision, fields.note));
  } else {
    const existing = await first<Flight>(
      'SELECT * FROM flights WHERE id=?',
      key,
    );
    if (existing) {
      ensure(
        Object.entries(fields).every(
          ([k, v]) => existing[k as keyof Flight] === v,
        ),
        '다른 항편에 사용된 요청 번호입니다.',
        409,
      );
      return { id: key };
    }
    commands = [
      statement(
        `INSERT INTO flights(id,${Object.keys(fields).join(',')},revision,createdAt,updatedAt) SELECT ?,${Object.keys(
          fields,
        )
          .map(() => '?')
          .join(
            ',',
          )},?,?,? WHERE EXISTS(SELECT 1 FROM hubs WHERE id=? AND active=1)`,
        key,
        ...Object.values(fields),
        revision,
        stamp,
        stamp,
        fields.hubId,
      ),
      flightAudit(
        member,
        key,
        '항편 등록',
        `${fields.code} ${fields.origin} → ${fields.destination}`,
        revision,
      ),
    ];
  }
  try {
    const r = await database().batch(commands);
    ensure(
      r[0].meta.changes === 1,
      '항편 또는 연결 오더가 변경되었습니다. 새로고침하세요.',
      409,
    );
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '같은 항편명·출발시간이 이미 등록되었습니다.', 409);
    throw e;
  }
  return { id: key };
}
export async function saveRate(
  member: Member,
  flightId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const flight = await visibleFlight(member, flightId);
  ensure(
    flight.revision === data.flightRevision,
    '항편이 변경되었습니다. 새로고침하세요.',
    409,
  );
  ensure(
    flight.status !== 'departed' && flight.status !== 'cancelled',
    '종료된 항편의 단가는 변경할 수 없습니다.',
    409,
  );
  const currency = parseCurrency(data.currency),
    merchantUnit = rateUnit(data.merchantUnit),
    driverUnit = rateUnit(data.driverUnit),
    merchantRate = toMinorUnits(data.merchantRate, currency),
    driverRate = toMinorUnits(data.driverRate, currency);
  ensure(merchantRate > 0, '업주 단가는 0보다 커야 합니다.');
  const prior = await first<FlightRate>(
    'SELECT * FROM flight_rates WHERE flightId=? AND currency=?',
    flightId,
    currency,
  );
  ensure(
    (prior?.revision || '') === (data.revision || ''),
    '단가가 변경되었습니다. 새로고침하세요.',
    409,
  );
  const revision = id(),
    rateId = prior?.id || id(),
    stamp = now();
  const weightRules = JSON.stringify(
    data.weightRules === undefined
      ? readWeightRules(prior?.weightRules)
      : validateWeightRules(data.weightRules),
  );
  const tariffRules = JSON.stringify(
    data.tariffRules === undefined
      ? readTariffRules(prior?.tariffRules)
      : validateTariffRules(data.tariffRules),
  );
  const r = await approvedBatch(member, 'rate', flightId, data, `${flight.code} · 변경할 단가 및 산정 기준\n${describeTerms(data)}`, [
    statement(
      'UPDATE flights SET revision=?,updatedAt=? WHERE id=? AND revision=?',
      revision,
      stamp,
      flightId,
      flight.revision,
    ),
    statement(
      `INSERT INTO flight_rates(id,flightId,currency,merchantUnit,merchantRate,driverUnit,driverRate,revision,updatedAt,weightRules,tariffRules) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?) ON CONFLICT(flightId,currency) DO UPDATE SET merchantUnit=excluded.merchantUnit,merchantRate=excluded.merchantRate,driverUnit=excluded.driverUnit,driverRate=excluded.driverRate,revision=excluded.revision,updatedAt=excluded.updatedAt,weightRules=excluded.weightRules,tariffRules=excluded.tariffRules`,
      rateId,
      flightId,
      currency,
      merchantUnit,
      merchantRate,
      driverUnit,
      driverRate,
      revision,
      stamp,
      weightRules,
      tariffRules,
      flightId,
      revision,
    ),
    flightAudit(
      member,
      flightId,
      '항편 단가 변경',
      `${currency} · 업주 ${merchantRate}/${merchantUnit} · 기사 ${driverRate}/${driverUnit} (최소 화폐단위) · 중량 기준 ${weightRules} · 최소 운임/유류할증 ${tariffRules}`,
      revision,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '다른 관리자가 항편을 변경했습니다. 새로고침하세요.',
    409,
  );
  return { id: rateId };
}
