import type { Member, Order } from '@/domain/types';
import { staffTask } from '@/domain/staff';
import { admin } from '@/server/auth';
import { first } from '@/server/db';
import { parseQr } from '@/domain/orders';
import { ensure, text } from '@/domain/validation';
export function warehouseAccess(m: Member, write = false) {
  admin(m);
  ensure(
    !write || staffTask(m, ['warehouse']),
    '창고 담당자 또는 상급자만 위치·실사를 처리할 수 있습니다.',
    403,
  );
}
export async function receivedBox(code: unknown) {
  let qr;
  try {
    qr = parseQr(text(code, '박스 QR', 1000));
  } catch {
    ensure(false, '유효한 박스 QR을 스캔하세요.');
  }
  const order = await first<Order>(
    'SELECT * FROM orders WHERE qrToken=?',
    qr.token,
  );
  ensure(order && qr.parcel <= order.boxes, '등록된 박스가 아닙니다.', 404);
  ensure(
    order.status !== 'cancelled' &&
      (await first(
        "SELECT id FROM scans WHERE orderId=? AND parcel=? AND stage='receive'",
        order.id,
        qr.parcel,
      )),
    '입고 스캔을 완료한 박스만 처리할 수 있습니다.',
    409,
  );
  return { order, parcel: qr.parcel };
}
