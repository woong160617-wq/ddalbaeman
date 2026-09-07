import { actor, admin } from '@/server/auth';
import { respond } from '@/server/http';
import { all, now } from '@/server/db';
import { ensure } from '@/domain/validation';
import { getFlight } from '@/server/services/consols/common';
export async function GET(r: Request) {
  return respond(async () => {
    admin(await actor('GET /api/rollovers/targets'));
    const p = new URL(r.url).searchParams,
      f = await getFlight(p.get('sourceFlightId') || ''),
      page = Number(p.get('page') || 0),
      q = (p.get('q') || '').trim().toUpperCase().slice(0, 100);
    ensure(
      Number.isInteger(page) && page >= 0 && page <= 10000,
      '페이지를 확인하세요.',
    );
    const rows = await all(
      "SELECT f.id,f.code,f.departureAt,f.cutoffAt,f.timezone FROM flights f WHERE f.origin=? AND f.destination=? AND f.hubId=? AND f.departureAt>? AND f.cutoffAt>? AND f.status='open' AND instr(upper(f.code),?)>0 AND NOT EXISTS(SELECT 1 FROM flight_masters m WHERE m.flightId=f.id AND m.stage<>'registered') ORDER BY f.departureAt,f.id LIMIT 31 OFFSET ?",
      f.origin,
      f.destination,
      f.hubId,
      f.departureAt,
      now(),
      q,
      page * 30,
    );
    return { rows: rows.slice(0, 30), hasMore: rows.length > 30 };
  }, 'GET /api/rollovers/targets');
}
