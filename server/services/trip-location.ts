import { ensure, number, uuid } from '@/domain/validation';
import { supervisor } from '@/domain/staff';
import type { Member } from '@/domain/types';
import { all, statement, id } from '../db';

const held = `o.status IN ('assigned','picked_up') AND o.pickedCount>o.receivedCount
AND EXISTS(SELECT 1 FROM scans s WHERE s.orderId=o.id AND s.actorId=? AND s.stage='pickup'
 AND NOT EXISTS(SELECT 1 FROM scans r WHERE r.orderId=o.id AND r.stage='receive' AND r.parcel=s.parcel))`;
const denied = '위치 공유가 종료되었습니다.';
async function expire(now: number) {
  await statement('DELETE FROM trip_locations WHERE expires<=?', now).run();
}
export async function tripLocations(m: Member) {
  const now = Date.now();
  if (m.role === 'driver' && m.partnerId) {
    await expire(now);
    return {
      now,
      rows: await all(
        `SELECT o.id,o.reference FROM orders o WHERE o.driverId=? AND ${held} ORDER BY o.updatedAt DESC`,
        m.partnerId,
        m.id,
      ),
    };
  }
  ensure(
    supervisor(m) || (m.role === 'admin' && m.staffProfile === 'dispatch'),
    '담당 업무 권한이 없습니다.',
    403,
  );
  await expire(now);
  return {
    now,
    rows: await all(
      `SELECT o.id,o.reference,t.lat,t.lon,t.accuracy,t.measured,t.expires FROM trip_locations t JOIN orders o ON t.orderId=o.id AND t.driverId=o.driverId JOIN members m ON m.id=t.actorId AND m.partnerId=t.driverId AND m.role='driver'
 WHERE t.expires>? AND t.lat IS NOT NULL AND ${held.replace('s.actorId=?', 's.actorId=t.actorId')} ORDER BY t.measured DESC`,
      now,
    ),
  };
}
export async function changeLocation(m: Member, d: Record<string, unknown>) {
  ensure(m.role === 'driver' && m.partnerId, '담당 업무 권한이 없습니다.', 403);
  const key = uuid(d.orderId),
    now = Date.now(),
    driver = m.partnerId;
  if (d.action === 'stop') {
    await statement(
      'DELETE FROM trip_locations WHERE orderId=? AND actorId=? AND session=?',
      key,
      m.id,
      uuid(d.session),
    ).run();
    return { stopped: true };
  }
  const scope = `SELECT 1 FROM orders o WHERE o.id=? AND o.driverId=? AND ${held}`;
  if (d.action === 'start') {
    ensure(d.consent === true, denied, 403);
    const session = id();
    const r = await statement(
      `INSERT INTO trip_locations(orderId,actorId,driverId,session,expires,measured)
 SELECT ?,?,?,?,?,0 WHERE EXISTS(${scope}) ON CONFLICT(orderId) DO UPDATE SET actorId=excluded.actorId,driverId=excluded.driverId,session=excluded.session,expires=excluded.expires,measured=0,lat=NULL,lon=NULL,accuracy=NULL`,
      key,
      m.id,
      driver,
      session,
      now + 45000,
      key,
      driver,
      m.id,
    ).run();
    ensure(r.meta.changes === 1, denied, 409);
    return { session };
  }
  ensure(d.action === 'fix', denied);
  const measured = number(d.measured, 'GPS', now - 25000, now + 5000, true),
    lat = number(d.lat, 'GPS', -90, 90),
    lon = number(d.lon, 'GPS', -180, 180),
    accuracy = number(d.accuracy, 'GPS', 0, 50000);
  const r = await statement(
    `UPDATE trip_locations SET lat=?,lon=?,accuracy=?,measured=?,expires=?
 WHERE orderId=? AND actorId=? AND session=? AND driverId=? AND expires>? AND measured<? AND EXISTS(${scope})`,
    Math.round(lat * 1000) / 1000,
    Math.round(lon * 1000) / 1000,
    Math.max(100, Math.ceil(accuracy)),
    measured,
    Math.min(now, measured) + 45000,
    key,
    m.id,
    uuid(d.session),
    driver,
    now,
    measured,
    key,
    driver,
    m.id,
  ).run();
  ensure(r.meta.changes === 1, denied, 409);
  return { expires: Math.min(now, measured) + 45000 };
}
