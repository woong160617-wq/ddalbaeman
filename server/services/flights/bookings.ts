import type { Member, Order } from '@/domain/types';
import type {
  Flight,
  FlightRate,
  FlightBooking,
  OrderFlight,
} from '@/domain/flights';
import { bookingCharge } from '@/domain/flights';
import { ensure, text } from '@/domain/validation';
import { parseCurrency } from '@/domain/money';
import { all, first, now } from '@/server/db';
import { readBookingMeasurements } from './weights';
import { quoteFlightCharges } from './pricing';
import { activeContracts } from '../contracts/query';
import { currentCharges } from '../remeasurements/query';
export async function prepareFlight(
  data: Record<string, unknown>,
  merchantId: string,
  pricedAt = now(),
) {
  if (!data.flightId) return null;
  const flight = await first<Flight>(
    'SELECT * FROM flights WHERE id=?',
    text(data.flightId, '항편'),
  );
  ensure(
    flight && flight.status === 'open' && flight.cutoffAt > now(),
    '접수 가능한 항편을 선택하세요.',
    409,
  );
  const currency = parseCurrency(data.currency);
  const rate = await first<FlightRate>(
    'SELECT * FROM flight_rates WHERE flightId=? AND currency=?',
    flight.id,
    currency,
  );
  ensure(rate, '이 항편에 선택 통화의 단가가 없습니다.');
  ensure(
    data.rateRevision === rate.revision &&
      data.flightRevision === flight.revision,
    '항편 일정 또는 단가가 변경되었습니다. 최신 금액을 확인하고 다시 접수하세요.',
    409,
  );
  const contracts = await activeContracts([flight.id], merchantId, pricedAt);
  const matches = contracts.filter((c) => c.currency === currency);
  ensure(
    matches.length <= 1,
    '중복 계약이 있습니다. 관리자에게 확인하세요.',
    409,
  );
  const contract = matches[0];
  ensure(
    contract
      ? data.contractId === contract.id &&
          data.contractRevision === contract.revision
      : !data.contractId && !data.contractRevision,
    '적용 계약이 변경되었습니다. 최신 항편과 계약 단가를 확인하세요.',
    409,
  );
  return {
    flight,
    rate,
    ...quoteFlightCharges(rate, data, pricedAt, contract),
  };
}
export async function attachFlights(
  member: Member,
  orders: Order[],
  includeMeasurements = false,
): Promise<Order[]> {
  if (!orders.length) return orders;
  const rows = await all<
    FlightBooking & {
      liveDeparture: string;
      liveFlightId: string;
      liveCode: string;
      liveTimezone: string;
      arrivalAt: string;
      cutoffAt: string;
      status: Flight['status'];
    }
  >(
    `SELECT b.*,f.id liveFlightId,f.code liveCode,f.timezone liveTimezone,f.departureAt liveDeparture,f.arrivalAt,f.cutoffAt,f.status FROM order_flights b JOIN shipment_flights s ON s.orderId=b.orderId JOIN flights f ON f.id=s.flightId WHERE b.orderId IN (SELECT value FROM json_each(?))`,
    JSON.stringify(orders.map((o) => o.id)),
  );
  const byId = new Map(rows.map((b) => [b.orderId, b]));
  const measured =
    member.role !== 'driver'
      ? await currentCharges(orders.map((o) => o.id))
      : new Map();
  return orders.map((o) => {
    const b = byId.get(o.id);
    if (!b) return o;
    const flight: OrderFlight = {
      ...(includeMeasurements
        ? { measurements: readBookingMeasurements(b.measurements) }
        : {}),
      id: b.liveFlightId,
      code: b.liveCode,
      bookedCode: b.code,
      moved: b.liveFlightId !== b.flightId,
      origin: b.origin,
      destination: b.destination,
      departureAt: b.liveDeparture,
      arrivalAt: b.arrivalAt,
      cutoffAt: b.cutoffAt,
      timezone: b.liveTimezone,
      status: b.status,
      ...(member.role !== 'driver'
        ? {
            merchant: measured.get(b.orderId) || bookingCharge(b, 'receivable'),
          }
        : {}),
      ...(member.role !== 'merchant'
        ? { driver: bookingCharge(b, 'payable') }
        : {}),
    };
    return {
      ...o,
      flight,
      ...(member.role === 'driver' ? { fee: b.driverAmount } : {}),
    };
  });
}
