import type { Member } from '@/domain/types';
import { first, id, now, statement } from '@/server/db';
import { ensure } from '@/domain/validation';
import type { Flight } from '@/domain/flights';
export async function visibleFlight(member: Member, flightId: string) {
  const flight = await first<Flight>(
    'SELECT * FROM flights WHERE id=?',
    flightId,
  );
  ensure(flight, '항편을 찾을 수 없습니다.', 404);
  if (member.role === 'driver')
    ensure(
      await first(
        'SELECT id FROM partners WHERE id=? AND hubId=? UNION SELECT o.id FROM orders o JOIN shipment_flights b ON b.orderId=o.id LEFT JOIN deliveries d ON d.orderId=o.id WHERE b.flightId=? AND (o.driverId=? OR d.driverId=?)',
        member.partnerId,
        flight.hubId,
        flightId,
        member.partnerId,
        member.partnerId,
      ),
      '지정 입고지 또는 배차 항편만 확인할 수 있습니다.',
      403,
    );
  return flight;
}
export function flightAudit(
  member: Member,
  flightId: string,
  action: string,
  detail: string,
  revision: string,
) {
  return statement(
    'INSERT INTO flight_events (id,flightId,actorId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)',
    id(),
    flightId,
    member.id,
    member.name,
    action,
    detail,
    now(),
    flightId,
    revision,
  );
}
