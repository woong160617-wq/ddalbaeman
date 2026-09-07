import { approvedBatch } from '@/server/services/staff/approval-batch';
import type { Member, Order, Partner } from '@/domain/types';
import type {
  Invoice,
  InvoiceLine,
  Payment,
  BillingMode,
} from '@/domain/billing';
import {
  billingMode,
  billingPeriod,
  billingDate,
  direction,
} from '@/domain/billing';
import { parseCurrency, toMinorUnits } from '@/domain/money';
import { ensure, text, uuid } from '@/domain/validation';
import { all, database, first, id, now, statement } from '@/server/db';
import { admin } from '@/server/auth';
import { accessibleInvoice, audit } from './access';
import type { FlightBooking } from '@/domain/flights';
import { bookingCharge } from '@/domain/flights';
import { currentCharges } from '../remeasurements/query';
import { creditDueGate } from '../credit/rules';

export async function createInvoice(
  member: Member,
  data: Record<string, unknown>,
  source: 'admin' | 'self' = 'admin',
) {
  if (source === 'admin') admin(member);
  else
    ensure(
      member.role === 'merchant' &&
        data.partnerId === member.partnerId &&
        data.direction === 'receivable',
      '본인 업체의 운송비만 발행할 수 있습니다.',
      403,
    );
  const requestId = uuid(data.requestId),
    partnerId = text(data.partnerId, '거래처'),
    kind = direction(data.direction);
  const currency = parseCurrency(data.currency),
    mode = billingMode(data.mode),
    period = billingPeriod(data.period),
    dueDate = billingDate(data.dueDate);
  const existing = await first<Invoice>(
    'SELECT * FROM invoices WHERE id=?',
    requestId,
  );
  if (existing) {
    const priorLines = await all<InvoiceLine>(
      'SELECT * FROM invoice_lines WHERE invoiceId=?',
      requestId,
    );
    ensure(
      existing.partnerId === partnerId &&
        existing.direction === kind &&
        existing.currency === currency &&
        existing.mode === mode &&
        existing.period === period &&
        existing.dueDate === dueDate &&
        existing.memo === text(data.memo ?? '', '메모', 1000, false) &&
        Array.isArray(data.lines) &&
        data.lines.length === priorLines.length &&
        data.lines.every((raw: unknown) => {
          if (!raw || typeof raw !== 'object') return false;
          const line = raw as Record<string, unknown>;
          return priorLines.some(
            (p) =>
              p.orderId === line.orderId &&
              p.amount === toMinorUnits(line.amount, currency),
          );
        }),
      '다른 명세서에 사용된 요청 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  const partner = await first<Partner>(
    'SELECT * FROM partners WHERE id=? AND active=1',
    partnerId,
  );
  ensure(
    partner && partner.kind === (kind === 'receivable' ? 'merchant' : 'driver'),
    '거래처를 확인하세요.',
  );
  ensure(
    Array.isArray(data.lines) &&
      data.lines.length > 0 &&
      data.lines.length <= 100,
    '한 청구서에 오더 1~100건을 선택하세요.',
  );
  ensure(
    mode === 'monthly' || data.lines.length === 1,
    '건별 결제는 오더 한 건만 선택하세요.',
  );
  const lines = data.lines.map((raw: unknown) => {
    ensure(raw && typeof raw === 'object', '청구 항목을 확인하세요.');
    const item = raw as Record<string, unknown>;
    const amount = toMinorUnits(item.amount, currency);
    ensure(amount > 0, '각 항목의 금액은 0보다 커야 합니다.');
    return { orderId: uuid(item.orderId), amount };
  });
  ensure(
    new Set(lines.map((l) => l.orderId)).size === lines.length,
    '오더가 중복되었습니다.',
  );
  const orders = await all<Order>(
    `SELECT * FROM orders WHERE id IN (${lines.map(() => '?').join(',')})`,
    ...lines.map((l) => l.orderId),
  );
  ensure(
    orders.length === lines.length &&
      orders.every(
        (o) =>
          o.status !== 'cancelled' &&
          o.currency === currency &&
          (kind === 'receivable' ? o.merchantId : o.driverId) === partnerId,
      ),
    '같은 거래처·통화의 유효한 오더를 선택하세요. 기사 지급은 배차된 오더만 가능합니다.',
  );
  const bookings = await all<FlightBooking>(
    'SELECT * FROM order_flights WHERE orderId IN (SELECT value FROM json_each(?))',
    JSON.stringify(lines.map((l) => l.orderId)),
  );
  if (kind === 'receivable') {
    const pending = await first<{ n: number }>(
      "SELECT count(*) n FROM measurement_reviews WHERE status='pending' AND orderId IN (SELECT value FROM json_each(?))",
      JSON.stringify(lines.map((l) => l.orderId)),
    );
    ensure(
      !pending?.n,
      '실측 차액 승인 대기 건은 승인 또는 반려 후 발행하세요.',
      409,
    );
  }
  const measured =
    kind === 'receivable'
      ? await currentCharges(lines.map((l) => l.orderId))
      : new Map();
  const calculations = new Map(
    bookings.map((b) => [
      b.orderId,
      {
        flightId: b.flightId,
        code: b.code,
        origin: b.origin,
        destination: b.destination,
        departureAt: b.departureAt,
        timezone: b.timezone,
        ...(measured.get(b.orderId) || bookingCharge(b, kind)),
      },
    ]),
  );
  for (const line of lines) {
    const c = calculations.get(line.orderId);
    if (c)
      ensure(
        c.amount === line.amount,
        '항편 오더는 저장된 단가와 승인된 실측으로 산출한 금액으로 발행해야 합니다.',
        409,
      );
    if (source === 'self')
      ensure(
        c && orders.find((o) => o.id === line.orderId)?.status === 'received',
        '업주는 입고 완료된 항편 오더만 직접 발행할 수 있습니다.',
        409,
      );
  }
  const keys = lines.map((l) => `${l.orderId}:${kind}`);
  const used = await first<{ n: number }>(
    `SELECT COUNT(*) n FROM invoice_lines WHERE activeKey IN (${keys.map(() => '?').join(',')})`,
    ...keys,
  );
  ensure(
    !used?.n,
    '이미 청구·지급 명세서에 포함된 오더입니다. 기존 명세서를 확인하세요.',
    409,
  );
  const mutation = id(),
    stamp = now(),
    total = lines.reduce((sum, l) => sum + l.amount, 0);
  const dueGate = creditDueGate(partnerId, currency, kind, dueDate);
  ensure(
    await first(`SELECT 1 ok WHERE ${dueGate.condition}`, ...dueGate.values),
    '화주에게 설정한 최대 결제 기한을 초과했습니다. 계약 기한을 확인하세요.',
    409,
  );
  // D1 batch is atomic. Order revisions and unique active keys prevent stale assignments and double invoicing.
  const commands = [
    statement(
      `INSERT INTO invoices (id,number,partnerId,partnerName,direction,currency,mode,period,dueDate,total,paid,status,memo,createdBy,createdAt,lastMutation) SELECT ?,?,?,?,?,?,?,?,?,?,0,'issued',?,?,?,? WHERE (SELECT COUNT(*) FROM orders o JOIN json_each(?) j ON o.id=json_extract(j.value,'$.id') AND o.lastMutation=json_extract(j.value,'$.revision'))=? AND (${dueGate.condition})`,
      requestId,
      `${kind === 'receivable' ? 'AR' : 'AP'}-${period.replace('-', '')}-${requestId.toUpperCase()}`,
      partnerId,
      partner.name,
      kind,
      currency,
      mode,
      period,
      dueDate,
      total,
      text(data.memo ?? '', '메모', 1000, false),
      member.id,
      stamp,
      mutation,
      JSON.stringify(
        orders.map((o) => ({ id: o.id, revision: o.lastMutation })),
      ),
      orders.length,
      ...dueGate.values,
    ),
    ...lines.map((l) =>
      statement(
        'INSERT INTO invoice_lines (id,invoiceId,orderId,reference,amount,activeKey,calculation) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM invoices WHERE id=? AND lastMutation=?)',
        id(),
        requestId,
        l.orderId,
        orders.find((o) => o.id === l.orderId)!.reference,
        l.amount,
        `${l.orderId}:${kind}`,
        calculations.has(l.orderId)
          ? JSON.stringify(calculations.get(l.orderId))
          : '',
        requestId,
        mutation,
      ),
    ),
    audit(
      member,
      requestId,
      '명세서 발행',
      `${lines.length}건 · ${period} · ${currency}`,
      mutation,
    ),
  ];
  let result;
  try {
    result = await database().batch(commands);
  } catch (e) {
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '다른 요청에서 이미 처리했습니다. 새로고침하세요.', 409);
    throw e;
  }
  ensure(
    result[0].meta.changes === 1,
    '오더가 변경되었습니다. 새로고침 후 다시 발행하세요.',
    409,
  );
  return { id: requestId };
}
export async function invoiceDetail(member: Member, invoiceId: string) {
  const invoice = await accessibleInvoice(member, invoiceId);
  const [lines, payments, events] = await Promise.all([
    all<InvoiceLine>(
      'SELECT id,invoiceId,orderId,reference,amount,calculation FROM invoice_lines WHERE invoiceId=?',
      invoiceId,
    ),
    all<Payment>(
      'SELECT id,invoiceId,amount,method,reference,memo,status,createdAt,confirmedAt FROM payments WHERE invoiceId=? ORDER BY createdAt DESC',
      invoiceId,
    ),
    all(
      'SELECT * FROM billing_events WHERE invoiceId=? ORDER BY createdAt DESC',
      invoiceId,
    ),
  ]);
  const adjustments =
    invoice.direction === 'receivable'
      ? await all(
          'SELECT id,orderId,reference,currency,amount,settled,period FROM weight_adjustments WHERE invoiceId=? ORDER BY createdAt,rowid',
          invoiceId,
        )
      : [];
  const offsets=await all("SELECT s.id,s.amount,s.period,s.businessDate,s.reference,s.reason,s.actorName,v.number voucherNumber FROM ledger_settlements s JOIN ledger_vouchers v ON v.id=s.voucherId WHERE s.kind='offset' AND s.targetType='invoice' AND s.targetId=? ORDER BY s.createdAt",invoiceId);
  const vouchers=await all('SELECT id,number,kind,direction,amount,settled,period FROM ledger_vouchers WHERE invoiceId=? ORDER BY createdAt',invoiceId);
  return { invoice, lines, payments, events, adjustments, offsets, vouchers };
}
export async function voidInvoice(
  member: Member,
  invoiceId: string,
  data: Record<string, unknown>,
) {
  admin(member);
  const invoice = await accessibleInvoice(member, invoiceId);
  const reason = text(data.reason, '취소 사유', 500),
    mutation = id();
  const result = await approvedBatch(
    member,
    'invoice_void',
    invoiceId,
    data,
    `${invoice.number} · ${invoice.partnerName} · ${invoice.currency} · 취소 사유: ${reason}`,
    [
      statement(
        "UPDATE invoices SET status='void',lastMutation=? WHERE id=? AND status='issued' AND paid=0 AND NOT EXISTS(SELECT 1 FROM payments WHERE invoiceId=? AND status='pending') AND NOT EXISTS(SELECT 1 FROM weight_adjustments WHERE invoiceId=invoices.id)",
        mutation,
        invoiceId,
        invoiceId,
      ),
      statement(
        'UPDATE invoice_lines SET activeKey=NULL WHERE invoiceId=? AND EXISTS(SELECT 1 FROM invoices WHERE id=? AND lastMutation=?)',
        invoiceId,
        invoiceId,
        mutation,
      ),
      audit(member, invoiceId, '명세서 취소', reason, mutation),
    ],
  );
  ensure(
    result[0].meta.changes === 1,
    '입금·확인 대기 또는 실측 차액 전표가 있거나 이미 취소된 명세서입니다. 차액 전표의 원본 명세서는 보존합니다.',
    409,
  );
  return { ok: true };
}
export async function savePreference(
  member: Member,
  data: Record<string, unknown>,
) {
  const partnerId =
    member.role === 'admin' ? text(data.partnerId, '거래처') : member.partnerId;
  ensure(
    partnerId && (await first('SELECT id FROM partners WHERE id=?', partnerId)),
    '거래처를 확인하세요.',
  );
  const mode: BillingMode = billingMode(data.mode);
  await statement(
    'INSERT INTO billing_preferences (partnerId,mode,updatedAt) VALUES (?,?,?) ON CONFLICT(partnerId) DO UPDATE SET mode=excluded.mode,updatedAt=excluded.updatedAt',
    partnerId,
    mode,
    now(),
  ).run();
  return { ok: true };
}
