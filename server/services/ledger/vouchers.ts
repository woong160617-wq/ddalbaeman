import type { Member } from '@/domain/types';
import type { Invoice } from '@/domain/billing';
import type { Voucher } from '@/domain/ledger';
import {
  billingPeriod,
  billingDate,
  billingToday,
  direction,
} from '@/domain/billing';
import { ensure, text, uuid } from '@/domain/validation';
import { toMinorUnits } from '@/domain/money';
import { first, statement, id, now } from '@/server/db';
import { ledgerAccess } from './access';
export async function createVoucher(m: Member, d: Record<string, unknown>) {
  ledgerAccess(m, true);
  const key = uuid(d.requestId),
    invoiceId = uuid(d.invoiceId),
    invoice = await first<Invoice>(
      'SELECT * FROM invoices WHERE id=?',
      invoiceId,
    );
  ensure(
    invoice && invoice.status === 'issued',
    '발행된 원본 명세서를 선택하세요.',
  );
  const kind = text(d.kind, '전표 종류');
  ensure(
    ['adjustment', 'refund'].includes(kind),
    '조정 또는 환불 전표를 선택하세요.',
  );
  const dir = direction(d.direction),
    amount = toMinorUnits(d.amount, invoice.currency),
    period = billingPeriod(d.period),
    dueDate = billingDate(d.dueDate),
    reason = text(d.reason, '전표 사유', 1000),
    reference = text(d.reference, '증빙 참조', 200);
  ensure(amount > 0, '전표 금액은 0보다 커야 합니다.');
  ensure(
    period <= billingToday().slice(0, 7),
    '미래 월에 전표를 발행할 수 없습니다.',
  );
  ensure(
    kind !== 'refund' || dir !== invoice.direction,
    '환불 전표는 원본과 반대 결제 방향이어야 합니다.',
  );
  const normalized = {
      invoiceId,
      kind,
      direction: dir,
      amount,
      period,
      dueDate,
      reason,
      reference,
    },
    payload = JSON.stringify(normalized),
    prior = await first<Voucher>(
      'SELECT * FROM ledger_vouchers WHERE id=?',
      key,
    );
  if (prior) {
    ensure(
      prior.payload === payload && prior.createdBy === m.id,
      '다른 전표에 사용한 요청 번호입니다.',
      409,
    );
    return { id: key };
  }
  const partner = await first<{ kind: string }>(
    'SELECT kind FROM partners WHERE id=?',
    invoice.partnerId,
  );
  ensure(partner, '원본 거래처를 찾을 수 없습니다.');
  const result = await statement(
    `INSERT INTO ledger_vouchers(id,number,partnerId,partnerName,partnerKind,invoiceId,currency,kind,direction,amount,settled,period,dueDate,reason,reference,payload,createdBy,createdName,createdAt,revision) SELECT ?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM invoices WHERE id=? AND status='issued') AND (?<>'refund' OR coalesce((SELECT sum(amount) FROM ledger_vouchers WHERE invoiceId=? AND kind='refund'),0)+?<=(SELECT total FROM invoices WHERE id=?))`,
    key,
    'JV-' + period.replace('-', '') + '-' + key.toUpperCase(),
    invoice.partnerId,
    invoice.partnerName,
    partner.kind,
    invoiceId,
    invoice.currency,
    kind,
    dir,
    amount,
    period,
    dueDate,
    reason,
    reference,
    payload,
    m.id,
    m.name,
    now(),
    id(),
    invoiceId,
    kind,
    invoiceId,
    amount,
    invoiceId,
  ).run();
  ensure(
    result.meta.changes === 1,
    '원본 상태가 변경되었거나 누적 환불 전표가 원금을 초과합니다.',
    409,
  );
  return { id: key };
}
