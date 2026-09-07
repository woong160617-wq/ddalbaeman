import type { Member, Order } from '@/domain/types';
import type { CreditAccount, CreditRequest } from '@/domain/credit';
import { financialAccess, supervisor } from '@/domain/staff';
import { parseCurrency, toMinorUnits, formatMoney } from '@/domain/money';
import { ensure, text, number, uuid } from '@/domain/validation';
import { database, first, id, now, statement } from '@/server/db';
import { creditMerchant } from './query';
import { creditPayload } from './rules';
import { createOrder } from '../create-order';
export async function saveCreditAccount(m: Member, d: Record<string, unknown>) {
  ensure(
    m.role === 'admin' && financialAccess(m),
    '회계 담당자 또는 상급자만 외상 조건을 변경할 수 있습니다.',
    403,
  );
  const merchantId = await creditMerchant(m, d.merchantId),
    currency = parseCurrency(d.currency),
    limit = toMinorUnits(d.limit, currency),
    dueDays = number(d.dueDays, '결제 기한', 0, 180, true),
    zone = text(d.timezone, '업무 시간대'),
    reason = text(d.reason, '변경 사유', 1000);
  ensure(
    ['Asia/Seoul', 'Asia/Shanghai', 'Asia/Ho_Chi_Minh'].includes(zone),
    '업무 시간대를 확인하세요.',
  );
  ensure(
    typeof d.enabled === 'boolean' && typeof d.blockOverdue === 'boolean',
    '외상 관리 조건을 선택하세요.',
  );
  const prior = await first<CreditAccount>(
      'SELECT * FROM credit_accounts WHERE merchantId=? AND currency=?',
      merchantId,
      currency,
    ),
    revision = id(),
    stamp = now();
  ensure(
    (prior?.revision || '') === (d.revision || ''),
    '외상 조건이 변경되었습니다. 새로고침하세요.',
    409,
  );
  const result = await database().batch([
    statement(
      "INSERT INTO credit_accounts(id,merchantId,currency,limitMinor,enabled,blockOverdue,dueDays,timezone,revision,updatedAt,updatedBy) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE coalesce((SELECT revision FROM credit_accounts WHERE merchantId=? AND currency=?),'')=? ON CONFLICT(merchantId,currency) DO UPDATE SET limitMinor=excluded.limitMinor,enabled=excluded.enabled,blockOverdue=excluded.blockOverdue,dueDays=excluded.dueDays,timezone=excluded.timezone,revision=excluded.revision,updatedAt=excluded.updatedAt,updatedBy=excluded.updatedBy",
      prior?.id || id(),
      merchantId,
      currency,
      limit,
      Number(d.enabled),
      Number(d.blockOverdue),
      dueDays,
      zone,
      revision,
      stamp,
      m.id,
      merchantId,
      currency,
      prior?.revision || '',
    ),
    statement(
      'INSERT INTO credit_events(id,merchantId,currency,action,detail,actorId,actorName,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM credit_accounts WHERE merchantId=? AND currency=? AND revision=?)',
      revision,
      merchantId,
      currency,
      '외상 조건 변경',
      `${d.enabled ? '한도 ' + formatMoney(limit, currency) : '한도 제한 없음'} · 발행 후 ${dueDays}일 · ${zone} · 연체 차단 ${d.blockOverdue ? '사용' : '중지'} · ${reason}`,
      m.id,
      m.name,
      stamp,
      merchantId,
      currency,
      revision,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '외상 조건이 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: merchantId };
}
export async function queueCreditRequest(
  m: Member,
  data: Record<string, unknown>,
  order: Order,
) {
  const { payload, hash } = await creditPayload(data, order.merchantId);
  const existing = await first<{
    merchantId: string;
    payloadHash: string;
    status: string;
    expiresAt: string;
  }>(
    'SELECT merchantId,payloadHash,status,expiresAt FROM credit_requests WHERE id=?',
    order.id,
  );
  ensure(
    !existing ||
      (existing.merchantId === order.merchantId &&
        existing.payloadHash === hash),
    '다른 접수 내용에 사용한 요청 번호입니다. 새 오더로 접수하세요.',
    409,
  );
  ensure(
    existing?.status !== 'rejected' &&
      !(existing?.status === 'approved' && existing.expiresAt <= now()),
    '반려되었거나 승인 기한이 지난 요청입니다. 새 오더로 다시 요청하세요.',
    409,
  );
  await statement(
    'INSERT INTO credit_requests(id,merchantId,currency,amount,payload,payloadHash,summary,reason,requesterId,requesterName,createdAt) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
    order.id,
    order.merchantId,
    order.currency,
    order.fee,
    payload,
    hash,
    `${order.customerName} · ${order.items} · ${order.boxes}박스 · ${order.weight}kg · ${formatMoney(order.fee, order.currency)}`,
    '외상 한도 초과 또는 미결 연체',
    m.id,
    m.name,
    now(),
  ).run();
  ensure(
    false,
    '외상 한도 또는 연체 조건으로 접수를 보류했습니다. 외상 한도·연체 메뉴에 예외 승인 요청을 저장했습니다.',
    409,
  );
}
type StoredRequest = CreditRequest & {
  payload: string;
  payloadHash: string;
  reviewerId: string;
};
export async function handleCreditRequest(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  uuid(key);
  ensure(m.role !== 'driver', '외상 관리 권한이 없습니다.', 403);
  const r = await first<StoredRequest>(
    'SELECT * FROM credit_requests WHERE id=?',
    key,
  );
  ensure(r, '예외 요청을 찾을 수 없습니다.', 404);
  ensure(
    m.role === 'admin' || m.partnerId === r.merchantId,
    '다른 화주의 요청입니다.',
    403,
  );
  const action = text(d.action, '요청 처리');
  if (action === 'submit') {
    if (r.status === 'used') return { id: key };
    ensure(
      r.status === 'approved' && r.expiresAt > now(),
      '승인 기한 안의 요청만 접수할 수 있습니다. 새 오더로 다시 요청하세요.',
      409,
    );
    return createOrder(m, JSON.parse(r.payload));
  }
  ensure(
    supervisor(m),
    '업무 총괄 또는 소유자만 예외 접수를 승인할 수 있습니다.',
    403,
  );
  ensure(
    m.staffProfile === 'owner' || m.id !== r.requesterId,
    '자신의 요청은 승인할 수 없습니다.',
    403,
  );
  ensure(
    action === 'approve' || action === 'reject',
    '승인 또는 반려를 선택하세요.',
  );
  const note = text(d.note, '검토 사유', 1000),
    hours =
      action === 'approve'
        ? number(d.hours ?? 24, '승인 유효 시간', 1, 72, true)
        : 0,
    stamp = now(),
    expires = hours
      ? new Date(Date.parse(stamp) + hours * 3600000).toISOString()
      : '';
  const status = action === 'approve' ? 'approved' : 'rejected';
  if (r.status === status) {
    ensure(
      r.reviewerId === m.id &&
        r.reviewNote === note &&
        (status === 'rejected' ||
          r.expiresAt ===
            new Date(Date.parse(r.reviewedAt) + hours * 3600000).toISOString()),
      '이미 다른 내용으로 검토한 요청입니다.',
      409,
    );
    return { id: key };
  }
  ensure(r.status === 'pending', '이미 처리한 예외 요청입니다.', 409);
  const eventId = id();
  const result = await database().batch([
    statement(
      "UPDATE credit_requests SET status=?,reviewerId=?,reviewerName=?,reviewNote=?,reviewedAt=?,expiresAt=? WHERE id=? AND status='pending'",
      status,
      m.id,
      m.name,
      note,
      stamp,
      expires,
      key,
    ),
    statement(
      'INSERT INTO credit_events(id,merchantId,currency,action,detail,actorId,actorName,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM credit_requests WHERE id=? AND reviewedAt=? AND reviewerId=?)',
      eventId,
      r.merchantId,
      r.currency,
      action === 'approve' ? '외상 예외 승인' : '외상 예외 반려',
      `${r.summary} · ${note}`,
      m.id,
      m.name,
      stamp,
      key,
      stamp,
      m.id,
    ),
  ]);
  ensure(result[0].meta.changes === 1, '이미 처리한 예외 요청입니다.', 409);
  return { id: key };
}
