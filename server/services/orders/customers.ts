import type { Member } from '@/domain/types';
import { all, first } from '@/server/db';
import { ensure, number } from '@/domain/validation';
export async function listCustomers(member: Member, p: URLSearchParams) {
  ensure(member.role !== 'driver', '고객 조회 권한이 없습니다.', 403);
  const merchantId =
      member.role === 'merchant' ? member.partnerId : p.get('merchantId'),
    q = (p.get('q') || '').trim(),
    page = number(Number(p.get('page') || 0), '페이지', 0, 100000, true);
  ensure(q.length <= 100, '검색어는 100자 이하로 입력하세요.');
  const filters: string[] = [],
    values: unknown[] = [];
  if (merchantId) {
    filters.push('merchantId=?');
    values.push(merchantId);
  }
  if (q) {
    filters.push('(name LIKE ? OR phone LIKE ? OR address LIKE ?)');
    values.push(...Array(3).fill('%' + q + '%'));
  }
  const where = filters.length ? filters.join(' AND ') : '1=1';
  const [rows, total] = await Promise.all([
    all(
      `SELECT * FROM customers WHERE ${where} ORDER BY updatedAt DESC,id DESC LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM customers WHERE ${where}`,
      ...values,
    ),
  ]);
  return { rows, total: total?.n || 0, page, pageSize: 50 };
}
