import type { Member } from '@/domain/types';
import type { Invoice } from '@/domain/billing';
import { ensure } from '@/domain/validation';
import { first, id, now, statement } from '@/server/db';
export async function accessibleInvoice(member: Member, invoiceId: string) {
  const invoice = await first<Invoice>(
    'SELECT * FROM invoices WHERE id=?',
    invoiceId,
  );
  ensure(invoice, '청구서를 찾을 수 없습니다.', 404);
  ensure(
    member.role === 'admin' ||
      (invoice.partnerId === member.partnerId &&
        invoice.direction ===
          (member.role === 'merchant' ? 'receivable' : 'payable')),
    '이 청구서에 접근할 수 없습니다.',
    403,
  );
  return invoice;
}
export function audit(
  member: Member,
  invoiceId: string,
  action: string,
  detail: string,
  mutation: string,
) {
  return statement(
    'INSERT INTO billing_events (id,invoiceId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM invoices WHERE id=? AND lastMutation=?)',
    id(),
    invoiceId,
    member.name,
    action,
    detail,
    now(),
    invoiceId,
    mutation,
  );
}
