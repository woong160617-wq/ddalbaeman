import type { Member, Order, Partner, Hub } from '@/domain/types';
import { ensure, text, number, date, phone, uuid } from '@/domain/validation';
import { database, first, id, now, statement } from '../db';
import { parseCurrency, toMinorUnits } from '@/domain/money';
import { prepareFlight } from './flights/bookings';
import type { FlightBooking } from '@/domain/flights';
import { noticeStatements } from './notices/generate';
import {
  creditPayload,
  creditGate,
  creditBlocked,
  consumeCreditRequest,
} from './credit/rules';
import { queueCreditRequest } from './credit/manage';
export async function prepareOrder(
  member: Member,
  data: Record<string, unknown>,
  importHash?: string,
) {
  ensure(
    member.role !== 'driver',
    '업주 또는 관리자만 접수할 수 있습니다.',
    403,
  );
  const requestId = uuid(data.requestId);
  const merchantId =
    member.role === 'merchant'
      ? member.partnerId
      : text(data.merchantId, '업체');
  const merchant = await first<Partner>(
    "SELECT * FROM partners WHERE id=? AND kind='merchant' AND active=1",
    merchantId,
  );
  ensure(merchant, '사용 가능한 출고 업체를 선택하세요.');
  const stamp = now();
  const booking = await prepareFlight(data, merchant.id, stamp);
  ensure(
    booking || data.measurements === undefined,
    '박스 규격 산정에는 항편을 선택하세요.',
  );
  const hubId = booking?.flight.hubId || text(data.hubId, '입고지');
  const hub = await first<Hub>(
    'SELECT * FROM hubs WHERE id=? AND active=1',
    hubId,
  );
  ensure(hub, '사용 가능한 입고지를 선택하세요.');
  const deadline =
      booking?.flight.cutoffAt || date(data.deadline, '입고 마감시간'),
    pickupAt = date(data.pickupAt, '픽업 준비시간');
  ensure(
    Date.parse(deadline) > Date.now(),
    '입고 마감시간은 현재 이후여야 합니다.',
  );
  ensure(
    pickupAt < deadline,
    '픽업 준비시간은 입고 마감시간보다 빨라야 합니다.',
  );
  const customerName = text(data.customerName, '고객명', 100),
    customerPhone = phone(data.customerPhone),
    customerAddress = text(data.customerAddress, '고객 주소', 400);
  const currency = parseCurrency(data.currency ?? 'KRW');
  const reference = `DB-${stamp.slice(2, 10).replaceAll('-', '')}-${requestId.slice(0, 8).toUpperCase()}`;
  const pickupAddress = text(data.pickupAddress, '픽업 주소', 400);
  // The neighbourhood and coarse position belong to the registered pickup
  // address only. Another address typed for this order stays undisclosed.
  const registered = pickupAddress === merchant.address;
  const order: Order = {
    id: requestId,
    reference,
    merchantId: merchant.id,
    merchantName: merchant.name,
    customerName,
    customerPhone,
    customerAddress,
    pickupAddress,
    pickupPhone: phone(data.pickupPhone),
    hubId,
    driverId: null,
    status: 'pending',
    resumeStatus: null,
    boxes: number(data.boxes, '박스 수', 1, 300, true),
    weight: number(data.weight, '총 중량', 0.01, 30000),
    items: text(data.items, '품목', 200),
    notes: text(data.notes ?? '', '요청사항', 1000, false),
    deadline,
    pickupAt,
    fee: booking?.merchant.amount ?? toMinorUnits(data.fee ?? 0, currency),
    currency,
    qrToken: id(),
    createdAt: stamp,
    updatedAt: stamp,
    pickedCount: 0,
    receivedCount: 0,
    issue: '',
    lastMutation: id(),
    pickupArea: registered ? merchant.area || '' : '',
    pickupLat: registered ? (merchant.lat ?? null) : null,
    pickupLon: registered ? (merchant.lon ?? null) : null,
  };
  const credit = await creditPayload(data, merchant.id),
    gate = creditGate(order, credit.hash);
  const keys = Object.keys(order),
    statements = [
      statement(
        `INSERT INTO orders (${keys.join(',')}) SELECT ${keys.map(() => '?').join(',')} WHERE ${booking ? "EXISTS(SELECT 1 FROM flights f JOIN flight_rates r ON r.flightId=f.id JOIN hubs h ON h.id=f.hubId WHERE f.id=? AND f.revision=? AND r.id=? AND r.revision=? AND f.status='open' AND f.cutoffAt>? AND h.active=1)" : '1=1'} ${importHash ? 'AND EXISTS(SELECT 1 FROM bulk_keys WHERE id=? AND sourceHash=?)' : ''} AND (${gate.condition})`,
        ...Object.values(order),
        ...(booking
          ? [
              booking.flight.id,
              booking.flight.revision,
              booking.rate.id,
              booking.rate.revision,
              stamp,
            ]
          : []),
        ...(importHash ? [requestId, importHash] : []),
        ...gate.values,
      ),
      statement(
        'INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)',
        id(),
        requestId,
        member.name,
        '오더 접수',
        `${order.boxes}박스 · ${hub.name}`,
        stamp,
        requestId,
        order.lastMutation,
      ),
    ];
  if (booking) {
    const { flight, rate, merchant: mc, driver: dc } = booking;
    const row: FlightBooking = {
      contractSnapshot: JSON.stringify(booking.contractSnapshot || {}),
      tariffSnapshot: JSON.stringify(booking.tariffSnapshot),
      weightSnapshot: JSON.stringify(booking.weightSnapshot),
      measurements: JSON.stringify(booking.measurements),
      orderId: requestId,
      flightId: flight.id,
      rateId: rate.id,
      currency,
      code: flight.code,
      origin: flight.origin,
      destination: flight.destination,
      departureAt: flight.departureAt,
      timezone: flight.timezone,
      merchantUnit: mc.unit,
      merchantRate: mc.unitPrice,
      merchantQuantity: mc.quantity,
      merchantAmount: mc.amount,
      driverUnit: dc.unit,
      driverRate: dc.unitPrice,
      driverQuantity: dc.quantity,
      driverAmount: dc.amount,
      createdAt: stamp,
    };
    statements.push(
      statement(
        `INSERT INTO order_flights(${Object.keys(row).join(',')}) SELECT ${Object.keys(
          row,
        )
          .map(() => '?')
          .join(
            ',',
          )} WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)`,
        ...Object.values(row),
        requestId,
        order.lastMutation,
      ),
    );
  }
  if (booking)
    statements.push(
      ...noticeStatements(
        booking.flight.id,
        'issued',
        'EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?)',
        [requestId, order.lastMutation],
      ),
    );
  if (data.saveCustomer === true)
    statements.push(
      statement(
        'INSERT INTO customers (id,merchantId,name,phone,address,updatedAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=?) ON CONFLICT(merchantId,name,phone) DO UPDATE SET address=excluded.address,updatedAt=excluded.updatedAt',
        id(),
        merchant.id,
        customerName,
        customerPhone,
        customerAddress,
        stamp,
        requestId,
        order.lastMutation,
      ),
    );
  statements.push(consumeCreditRequest(order, credit.hash));
  return { order, statements, creditHash: credit.hash };
}
export async function createOrder(
  member: Member,
  data: Record<string, unknown>,
) {
  ensure(
    member.role !== 'driver',
    '업주 또는 관리자만 접수할 수 있습니다.',
    403,
  );
  const requestId = uuid(data.requestId),
    merchantId =
      member.role === 'merchant'
        ? member.partnerId
        : text(data.merchantId, '업체');
  const existing = await first<Order>(
    'SELECT * FROM orders WHERE id=?',
    requestId,
  );
  if (existing) {
    ensure(existing.merchantId === merchantId, '요청 번호가 중복됩니다.', 409);
    return { id: existing.id };
  }
  const { order, statements, creditHash } = await prepareOrder(member, data);
  if (await creditBlocked(order, creditHash))
    await queueCreditRequest(member, data, order);
  let result;
  try {
    result = await database().batch(statements);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint')) {
      const replay = await first<Order>(
        'SELECT * FROM orders WHERE id=?',
        requestId,
      );
      if (replay?.merchantId === merchantId) return { id: requestId };
    }
    throw e;
  }
  // A shared hub also writes a reservation in the same statement.
  if (result[0].meta.changes === 0 && (await creditBlocked(order, creditHash)))
    await queueCreditRequest(member, data, order);
  ensure(
    result[0].meta.changes > 0,
    '항편 일정 또는 단가가 변경되었습니다. 새로고침 후 접수하세요.',
    409,
  );
  return { id: requestId };
}
