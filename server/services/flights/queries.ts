import type { Member } from '@/domain/types';
import type { Flight, FlightRate, FlightRow } from '@/domain/flights';
import { all, first } from '@/server/db';
import { ensure } from '@/domain/validation';
import { visibleFlight } from './access';
import { visibleWeightRules } from './weights';
import { visibleTariffRules } from './pricing';
import { activeContracts, contractMerchant } from '../contracts/query';
export async function listFlights(member: Member, params: URLSearchParams) {
  const merchantId = await contractMerchant(member, params.get('merchantId'));
  const conditions = ['1=1'],
    values: unknown[] = [];
  if (member.role === 'driver') {
    conditions.push(
      '(f.hubId=(SELECT hubId FROM partners WHERE id=?) OR EXISTS(SELECT 1 FROM shipment_flights b JOIN orders o ON o.id=b.orderId LEFT JOIN deliveries d ON d.orderId=o.id WHERE b.flightId=f.id AND (o.driverId=? OR d.driverId=?)))',
    );
    values.push(member.partnerId, member.partnerId, member.partnerId);
  }
  if (params.get('open') === '1') {
    conditions.push(
      "f.status='open' AND f.cutoffAt>? AND EXISTS(SELECT 1 FROM hubs WHERE id=f.hubId AND active=1)",
    );
    values.push(new Date().toISOString());
  }
  if (params.get('month')) {
    ensure(
      /^20\d{2}-(0[1-9]|1[0-2])$/.test(params.get('month')!),
      '운항월을 확인하세요.',
    );
    conditions.push(
      "substr(datetime(f.departureAt,CASE f.timezone WHEN 'Asia/Seoul' THEN '+9 hours' WHEN 'Asia/Shanghai' THEN '+8 hours' ELSE '+7 hours' END),1,7)=?",
    );
    values.push(params.get('month'));
  }
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const search = (params.get('q') || '').trim().slice(0, 100).toUpperCase();
  conditions.push(
    "instr(upper(f.code||' '||f.origin||' '||f.destination),?)>0",
  );
  values.push(search);
  const where = conditions.join(' AND '),
    pageSize = params.get('open') === '1' ? 100 : 30;
  const [rows, count] = await Promise.all([
    all<Flight>(
      `SELECT f.* FROM flights f WHERE ${where} ORDER BY f.departureAt,f.id LIMIT ? OFFSET ?`,
      ...values,
      pageSize,
      page * pageSize,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM flights f WHERE ${where}`,
      ...values,
    ),
  ]);
  const ids = JSON.stringify(rows.map((f) => f.id));
  const contracts = await activeContracts(
    rows.map((f) => f.id),
    merchantId,
  );
  const [alerts, rates, totals] = await Promise.all([
    all<{ id: string; flightId: string; title: string; severity: string }>(
      `SELECT a.id,a.flightId,a.title,a.severity FROM flight_alerts a WHERE a.status='active' AND a.flightId IN (SELECT value FROM json_each(?)) ${member.role === 'admin' ? '' : `AND EXISTS(SELECT 1 FROM shipment_flights b JOIN orders o ON o.id=b.orderId LEFT JOIN deliveries d ON d.orderId=o.id WHERE b.flightId=a.flightId AND ${member.role === 'merchant' ? 'o.merchantId=?' : '(o.driverId=? OR d.driverId=?)'})`}`,
      ids,
      ...(member.role === 'admin'
        ? []
        : member.role === 'merchant'
          ? [member.partnerId]
          : [member.partnerId, member.partnerId]),
    ),
    all<FlightRate>(
      'SELECT * FROM flight_rates WHERE flightId IN (SELECT value FROM json_each(?)) ORDER BY currency',
      ids,
    ),
    all<{
      flightId: string;
      orderCount: number;
      boxes: number;
      received: number;
    }>(
      `SELECT b.flightId,COUNT(*) orderCount,SUM(o.boxes) boxes,SUM(CASE WHEN o.status='received' THEN 1 ELSE 0 END) received FROM shipment_flights b JOIN orders o ON o.id=b.orderId LEFT JOIN deliveries d ON d.orderId=o.id WHERE b.flightId IN (SELECT value FROM json_each(?)) AND o.status!='cancelled' ${member.role === 'admin' ? '' : member.role === 'merchant' ? 'AND o.merchantId=?' : 'AND (o.driverId=? OR d.driverId=?)'} GROUP BY b.flightId`,
      ids,
      ...(member.role === 'admin'
        ? []
        : member.role === 'merchant'
          ? [member.partnerId]
          : [member.partnerId, member.partnerId]),
    ),
  ]);
  const flights: FlightRow[] = rows.map((f) => ({
    ...f,
    alerts: alerts
      .filter((a) => a.flightId === f.id)
      .map(({ id, title, severity }) => ({ id, title, severity })),
    ...(totals.find((t) => t.flightId === f.id) || {
      orderCount: 0,
      boxes: 0,
      received: 0,
    }),
    rates: rates
      .filter((r) => r.flightId === f.id)
      .map((r) => {
        const matches = contracts.filter(
          (c) => c.flightId === r.flightId && c.currency === r.currency,
        );
        ensure(
          matches.length <= 1,
          '중복 화주 계약을 관리자에게 확인하세요.',
          409,
        );
        const contract = matches[0];
        const effective = contract
          ? {
              ...r,
              merchantUnit: contract.unit,
              merchantRate: contract.tiers[0].unitPrice,
            }
          : r;
        return {
          id: r.id,
          currency: r.currency,
          revision: r.revision,
          ...visibleWeightRules(effective, member.role),
          ...visibleTariffRules(r, member.role),
          ...(contract ? { contract } : {}),
          ...(member.role !== 'driver'
            ? {
                merchant: {
                  unit: effective.merchantUnit,
                  unitPrice: effective.merchantRate,
                },
              }
            : {}),
          ...(member.role !== 'merchant'
            ? { driver: { unit: r.driverUnit, unitPrice: r.driverRate } }
            : {}),
        };
      }),
  }));
  return { flights, total: count?.n || 0, page, pageSize };
}
export async function flightHistory(member: Member, flightId: string) {
  await visibleFlight(member, flightId);
  ensure(
    member.role === 'admin',
    '관리자만 변경 이력을 확인할 수 있습니다.',
    403,
  );
  return {
    events: await all(
      'SELECT actorName,action,detail,createdAt FROM flight_events WHERE flightId=? ORDER BY createdAt DESC,rowid DESC LIMIT 100',
      flightId,
    ),
  };
}
