import type { Member } from '@/domain/types';
import type {
  CapacityLimit,
  CapacityTotals,
  CapacitySummary,
  CapacityRow,
} from '@/domain/capacity/types';
import { all, first, now } from '@/server/db';
import { admin } from '@/server/auth';
import { number, uuid } from '@/domain/validation';
import { staffTask } from '@/domain/staff';
import { getFlight } from '../consols/common';
import { capacitySource } from './source';
export async function capacityLimit(fid: string): Promise<CapacityLimit> {
  return (
    (await first<CapacityLimit>(
      'SELECT * FROM flight_capacity WHERE flightId=?',
      fid,
    )) || {
      flightId: fid,
      grams: 0,
      volumeMm3: 0,
      boxes: 0,
      warningPercent: 90,
      revision: '',
      updatedAt: '',
    }
  );
}
export async function capacitySummary(
  condition: string,
  args: unknown[],
): Promise<CapacitySummary> {
  const fields = [
    ['booked', 'boxes', 'grams', 'volumeMm3'],
    ['received', 'receivedBoxes', 'receivedGrams', 'receivedVolume'],
    ['loaded', 'loadedBoxes', 'loadedGrams', 'loadedVolume'],
  ];
  const totals = await first<Record<string, number>>(
    capacitySource(condition) +
      ' SELECT ' +
      fields
        .map(
          ([key, boxes, grams, volume]) =>
            `COALESCE(SUM(${boxes}>0),0) ${key}Orders,COALESCE(SUM(${boxes}),0) ${key}Boxes,COALESCE(SUM(${grams}),0) ${key}Grams,COALESCE(SUM(${volume}),0) ${key}Volume,COALESCE(SUM(${boxes}>0 AND ${grams} IS NULL),0) ${key}UnknownWeight,COALESCE(SUM(${boxes}>0 AND ${volume} IS NULL),0) ${key}UnknownVolume`,
        )
        .join(',') +
      ' FROM usage',
    ...args,
  );
  const result = {} as CapacitySummary;
  for (const [key] of fields) {
    result[key as keyof CapacitySummary] = {
      orders: totals![key + 'Orders'],
      boxes: totals![key + 'Boxes'],
      grams: totals![key + 'Grams'],
      volumeMm3: totals![key + 'Volume'],
      unknownWeight: totals![key + 'UnknownWeight'],
      unknownVolume: totals![key + 'UnknownVolume'],
    };
  }
  return result;
}
export async function capacityOverview(fid: string) {
  const [limit, summary] = await Promise.all([
    capacityLimit(fid),
    capacitySummary('s.flightId=?', [fid]),
  ]);
  return { limit, summary };
}
export async function projectedCapacity(fid: string, ids: string[]) {
  const [current, incoming] = await Promise.all([
    capacityOverview(fid),
    capacitySummary('o.id IN (SELECT value FROM json_each(?))', [
      JSON.stringify(ids),
    ]),
  ]);
  const projected = {} as CapacityTotals;
  for (const key of Object.keys(
    current.summary.booked,
  ) as (keyof CapacityTotals)[])
    projected[key] = current.summary.booked[key] + incoming.booked[key];
  return {
    limit: current.limit,
    current: current.summary.booked,
    incoming: incoming.booked,
    projected,
  };
}
export async function capacityReport(m: Member, q: URLSearchParams) {
  admin(m);
  const fid = uuid(q.get('flightId')),
    page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true),
    filter = q.get('candidates') === '1' ? 'WHERE canMove=1' : '',
    [flight, overview, rows, total, history] = await Promise.all([
      getFlight(fid),
      capacityOverview(fid),
      all<CapacityRow>(
        capacitySource('s.flightId=?') +
          `SELECT * FROM usage ${filter} ORDER BY reference,id LIMIT 50 OFFSET ?`,
        fid,
        page * 50,
      ),
      first<{ n: number }>(
        capacitySource('s.flightId=?') +
          `SELECT COUNT(*) n FROM usage ${filter}`,
        fid,
      ),
      all(
        'SELECT id,settings,reason,actorName,createdAt FROM capacity_events WHERE flightId=? ORDER BY createdAt DESC,id LIMIT 30',
        fid,
      ),
    ]);
  return {
    flight: {
      id: flight.id,
      code: flight.code,
      origin: flight.origin,
      destination: flight.destination,
      status: flight.status,
    },
    ...overview,
    rows,
    total: total?.n || 0,
    page,
    history,
    canEdit: staffTask(m, ['dispatch']),
    checkedAt: now(),
  };
}
