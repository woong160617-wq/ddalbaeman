import type { Member } from '@/domain/types';
import { financialAccess, supervisor } from '@/domain/staff';
import { ensure, uuid } from '@/domain/validation';
import { first } from '@/server/db';
import type { Voucher } from '@/domain/ledger';
export function ledgerAccess(m: Member, write = false) {
  ensure(m.role==='admin'||!!m.partnerId,'정산 거래처를 확인하세요.',403);
  ensure(
    write ? supervisor(m) : m.role !== 'admin' || financialAccess(m),
    '정산 전표의 발행·상계·마감은 총괄 또는 소유자만 가능합니다.',
    403,
  );
}
export async function voucherAccess(m: Member, key: string) {
  ledgerAccess(m);
  uuid(key);
  const v = await first<Voucher>(
    'SELECT * FROM ledger_vouchers WHERE id=?',
    key,
  );
  ensure(v, '정산 전표를 찾을 수 없습니다.', 404);
  ensure(
    m.role === 'admin' || v.partnerId === m.partnerId,
    '다른 거래처의 전표입니다.',
    403,
  );
  return v;
}
