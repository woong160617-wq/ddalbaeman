import type { Member } from '@/domain/types';
import type { CompanyNotice, NoticeDetail } from '@/domain/notices';
import { ensure } from '@/domain/validation';
import { all, first, now, statement } from '@/server/db';
export async function listNotices(member: Member, params: URLSearchParams) {
  ensure(
    member.role !== 'driver',
    '업체 공문은 업주와 관리자만 확인할 수 있습니다.',
    403,
  );
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const conditions = ['1=1'],
    values: unknown[] = [];
  if (member.role === 'merchant') {
    conditions.push('merchantId=?');
    values.push(member.partnerId);
  } else if (params.get('merchantId')) {
    conditions.push('merchantId=?');
    values.push(params.get('merchantId'));
  }
  if (params.get('alertId')) {
    conditions.push('alertId=?');
    values.push(params.get('alertId'));
  }
  if (params.get('unread') === '1') conditions.push('readAt IS NULL');
  const where = conditions.join(' AND ');
  const [notices, count, unread] = await Promise.all([
    all<CompanyNotice>(
      `SELECT * FROM company_notices WHERE ${where} ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?`,
      ...values,
      page * 30,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM company_notices WHERE ${where}`,
      ...values,
    ),
    first<{ n: number }>(
      `SELECT COUNT(*) n FROM company_notices WHERE readAt IS NULL ${member.role === 'merchant' ? 'AND merchantId=?' : ''}`,
      ...(member.role === 'merchant' ? [member.partnerId] : []),
    ),
  ]);
  return { notices, total: count?.n || 0, unread: unread?.n || 0 };
}
export async function noticeDetail(
  member: Member,
  noticeId: string,
): Promise<NoticeDetail> {
  const notice = await first<CompanyNotice>(
    'SELECT * FROM company_notices WHERE id=?',
    noticeId,
  );
  ensure(notice, '공문을 찾을 수 없습니다.', 404);
  ensure(
    member.role === 'admin' ||
      (member.role === 'merchant' && notice.merchantId === member.partnerId),
    '이 공문에 접근할 권한이 없습니다.',
    403,
  );
  const orders = await all<{
    orderId: string;
    reference: string;
    boxes: number;
  }>(
    'SELECT orderId,reference,boxes FROM notice_orders WHERE noticeId=? ORDER BY reference',
    noticeId,
  );
  return { notice, orders, viewerRole: member.role };
}
export async function readNotice(member: Member, noticeId: string) {
  await noticeDetail(member, noticeId);
  ensure(
    member.role === 'merchant',
    '수신 업체 계정으로 열람 확인하세요.',
    403,
  );
  await statement(
    'UPDATE company_notices SET readAt=?,readBy=? WHERE id=? AND merchantId=? AND readAt IS NULL',
    now(),
    member.name,
    noticeId,
    member.partnerId,
  ).run();
  return { ok: true };
}
