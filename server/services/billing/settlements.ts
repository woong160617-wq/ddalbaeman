import type { Member, Order, Partner } from '@/domain/types';
import type { FlightBooking } from '@/domain/flights';
import { bookingCharge } from '@/domain/flights';
import type {
  Calculation,
  SettlementData,
  SettlementLine,
} from '@/domain/settlement';
import {
  billingPeriod,
  billingToday,
  billingMode,
  billingDate,
  direction,
} from '@/domain/billing';
import { parseCurrency, majorAmount } from '@/domain/money';
import { ensure, text, uuid } from '@/domain/validation';
import { all, first, now } from '@/server/db';
import { createInvoice } from './invoices';
import { currentCharges } from '../remeasurements/query';
import type { WeightAdjustment } from '@/domain/remeasurements/types';
export async function settlementPreview(
  member: Member,
  params: URLSearchParams,
): Promise<SettlementData> {
  const partnerId =
    member.role === 'admin'
      ? text(params.get('partnerId'), '정산 거래처')
      : member.partnerId;
  const kind =
    member.role === 'admin'
      ? direction(params.get('direction'))
      : member.role === 'merchant'
        ? 'receivable'
        : 'payable';
  const currency = parseCurrency(params.get('currency') || 'KRW'),
    period = billingPeriod(params.get('period') || billingToday().slice(0, 7));
  const partner = await first<Partner>(
    'SELECT * FROM partners WHERE id=?',
    partnerId,
  );
  ensure(
    partner && partner.kind === (kind === 'receivable' ? 'merchant' : 'driver'),
    '정산 거래처를 확인하세요.',
  );
  const values: unknown[] = [kind, partnerId, currency, period],
    conditions = [
      `o.${kind === 'receivable' ? 'merchantId' : 'driverId'}=?`,
      "o.status!='cancelled'",
      'o.currency=?',
      "substr(datetime(COALESCE((SELECT billingDeadline FROM order_routes WHERE orderId=o.id),o.deadline),'+9 hours'),1,7)=?",
    ];
  if (params.get('flightId')) {
    conditions.push('b.flightId=?');
    values.push(params.get('flightId'));
  }
  const orders = await all<
    Order & {
      billingDeadline: string;
      flightId: string | null;
      invoiceId: string | null;
      invoiceNumber: string | null;
      invoiceAmount: number | null;
      invoiceCalculation: string | null;
    }
  >(
    `SELECT o.*,COALESCE((SELECT billingDeadline FROM order_routes WHERE orderId=o.id),o.deadline) billingDeadline,b.flightId,l.invoiceId,i.number invoiceNumber,l.amount invoiceAmount,l.calculation invoiceCalculation FROM orders o LEFT JOIN order_flights b ON b.orderId=o.id LEFT JOIN invoice_lines l ON l.activeKey=o.id||':'||? LEFT JOIN invoices i ON i.id=l.invoiceId WHERE ${conditions.join(' AND ')} ORDER BY o.deadline,o.reference LIMIT 1001`,
    ...values,
  );
  ensure(
    orders.length <= 1000,
    '정산 대상이 1,000건을 넘습니다. 항편을 선택해 나누어 산출하세요.',
    422,
  );
  const bookings = await all<FlightBooking>(
    'SELECT * FROM order_flights WHERE orderId IN (SELECT value FROM json_each(?))',
    JSON.stringify(orders.map((o) => o.id)),
  );
  const byId = new Map(bookings.map((b) => [b.orderId, b]));
  const measured =
    kind === 'receivable'
      ? await currentCharges(orders.map((o) => o.id))
      : new Map();
  const adjustments =
    kind === 'receivable'
      ? await all<WeightAdjustment>(
          'SELECT * FROM weight_adjustments WHERE orderId IN (SELECT value FROM json_each(?))',
          JSON.stringify(orders.map((o) => o.id)),
        )
      : [];
  const pending =
    kind === 'receivable'
      ? await all<{ orderId: string }>(
          "SELECT orderId FROM measurement_reviews WHERE status='pending' AND orderId IN (SELECT value FROM json_each(?))",
          JSON.stringify(orders.map((o) => o.id)),
        )
      : [];
  const lines: SettlementLine[] = orders.map((o) => {
    const b = byId.get(o.id);
    const calculation: Calculation | null = o.invoiceCalculation
      ? JSON.parse(o.invoiceCalculation)
      : b
        ? {
            flightId: b.flightId,
            code: b.code,
            origin: b.origin,
            destination: b.destination,
            departureAt: b.departureAt,
            timezone: b.timezone,
            ...(measured.get(b.orderId) || bookingCharge(b, kind)),
          }
        : null;
    const orderAdjustments = adjustments.filter((a) => a.orderId === o.id);
    const adjustmentAmount = orderAdjustments.reduce((s, a) => s + a.amount, 0);
    return {
      adjustments: orderAdjustments,
      adjustmentAmount,
      pendingMeasurement: pending.some((p) => p.orderId === o.id),
      orderId: o.id,
      reference: o.reference,
      status: o.status,
      boxes: o.boxes,
      weight: o.weight,
      deadline: o.billingDeadline,
      flightId: b?.flightId || null,
      flightCode: b?.code || '',
      departureAt: b?.departureAt || null,
      amount:
        (o.invoiceAmount != null ? o.invoiceAmount + adjustmentAmount : null) ??
        calculation?.amount ??
        (kind === 'receivable' ? o.fee : null),
      calculation,
      invoiceId: o.invoiceId,
      invoiceNumber: o.invoiceNumber,
    };
  });
  return {
    partnerId: partner.id,
    partnerName: partner.name,
    direction: kind,
    currency,
    period,
    generatedAt: now(),
    lines,
    total: lines.reduce((s, l) => s + (l.amount ?? 0), 0),
    completedTotal: lines
      .filter((l) => l.status === 'received')
      .reduce((s, l) => s + (l.amount ?? 0), 0),
    unpriced: lines.filter((l) => l.amount === null).length,
    eligibleIds: lines
      .filter(
        (l) =>
          l.status === 'received' &&
          l.flightId &&
          !l.invoiceId &&
          !l.pendingMeasurement &&
          (l.amount ?? 0) > 0,
      )
      .map((l) => l.orderId),
  };
}
export async function selfIssue(member: Member, data: Record<string, unknown>) {
  ensure(
    member.role === 'merchant',
    '업주만 본인 청구서를 직접 발행할 수 있습니다.',
    403,
  );
  const requestId = uuid(data.requestId),
    currency = parseCurrency(data.currency),
    mode = billingMode(data.mode),
    period = billingPeriod(data.period);
  ensure(
    Array.isArray(data.orderIds) &&
      data.orderIds.length > 0 &&
      data.orderIds.length <= 100,
    '오더 1~100건을 선택하세요.',
  );
  const ids = data.orderIds.map(uuid);
  ensure(new Set(ids).size === ids.length, '오더가 중복되었습니다.');
  // Read immutable prices, never client amounts. Prior issued orders are included for idempotent retries.
  const rows = await all<{ orderId: string; merchantAmount: number }>(
    "SELECT b.orderId,o.fee merchantAmount FROM order_flights b JOIN orders o ON o.id=b.orderId WHERE o.merchantId=? AND o.currency=? AND o.status='received' AND substr(datetime(COALESCE((SELECT billingDeadline FROM order_routes WHERE orderId=o.id),o.deadline),'+9 hours'),1,7)=? AND o.id IN (SELECT value FROM json_each(?))",
    member.partnerId,
    currency,
    period,
    JSON.stringify(ids),
  );
  ensure(
    rows.length === ids.length,
    '본인 업체의 해당 월·통화에 입고 완료된 항편 오더만 발행할 수 있습니다.',
    409,
  );
  // A lost issuance response may be retried after a later remeasurement approval.
  // Reuse that request's frozen invoice lines; createInvoice still verifies all request fields.
  const priorLines = await all<{ orderId: string; amount: number }>(
    "SELECT l.orderId,l.amount FROM invoice_lines l JOIN invoices i ON i.id=l.invoiceId WHERE i.id=? AND i.partnerId=? AND i.direction='receivable'",
    requestId,
    member.partnerId,
  );
  const priorAmounts = new Map(priorLines.map((l) => [l.orderId, l.amount]));
  return createInvoice(
    member,
    {
      requestId,
      partnerId: member.partnerId,
      direction: 'receivable',
      currency,
      mode,
      period,
      dueDate: billingDate(data.dueDate),
      memo: '업주 직접 산출 · 입고 완료 항편 오더',
      lines: rows.map((r) => ({
        orderId: r.orderId,
        amount: majorAmount(
          priorAmounts.get(r.orderId) ?? r.merchantAmount,
          currency,
        ),
      })),
    },
    'self',
  );
}
