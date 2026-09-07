import type { Member } from '@/domain/types';
import { all, files, first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
import { trackingAccess } from '../tracking/access';
import type { ParcelProgress, ParcelReceipt } from '@/domain/parcels';
export async function parcelProgress(member: Member, orderId: string) {
  const { order, delivery } = await trackingAccess(member, orderId);
  const [scans, destination, items, receipts] = await Promise.all([
    all<{ parcel: number; stage: string; createdAt: string }>(
      'SELECT parcel,stage,createdAt FROM scans WHERE orderId=?',
      orderId,
    ),
    all<{ parcel: number; createdAt: string }>(
      'SELECT parcel,createdAt FROM delivery_scans WHERE orderId=?',
      orderId,
    ),
    all<{ parcel: number; receiptId: string; createdAt: string }>(
      'SELECT i.parcel,i.receiptId,r.createdAt FROM receipt_items i JOIN delivery_receipts r ON r.id=i.receiptId WHERE i.orderId=?',
      orderId,
    ),
    all<{
      id: string;
      recipientName: string;
      parcels: string;
      createdAt: string;
    }>(
      'SELECT id,recipientName,parcels,createdAt FROM delivery_receipts WHERE orderId=? ORDER BY createdAt,id',
      orderId,
    ),
  ]);
  const rows: ParcelProgress[] = Array.from({ length: order.boxes }, (_, i) => {
    const parcel = i + 1,
      item = items.find((s) => s.parcel === parcel);
    return {
      parcel,
      pickedAt:
        scans.find((s) => s.parcel === parcel && s.stage === 'pickup')
          ?.createdAt || null,
      receivedAt:
        scans.find((s) => s.parcel === parcel && s.stage === 'receive')
          ?.createdAt || null,
      destinationAt:
        destination.find((s) => s.parcel === parcel)?.createdAt || null,
      receiptId: item?.receiptId || null,
      confirmedAt:
        item?.createdAt ||
        (delivery?.status === 'delivered' ? delivery.deliveredAt : null),
    };
  });
  return {
    rows,
    receipts: receipts.map((r) => ({
      ...r,
      parcels: JSON.parse(r.parcels),
    })) as ParcelReceipt[],
    remaining: rows.filter((r) => !r.confirmedAt).length,
  };
}
export async function receiptProof(
  member: Member,
  orderId: string,
  receiptId: string,
) {
  await trackingAccess(member, orderId);
  const r = await first<{ signatureKey: string }>(
    'SELECT signatureKey FROM delivery_receipts WHERE id=? AND orderId=?',
    uuid(receiptId),
    orderId,
  );
  ensure(r, '수취 확인서를 찾을 수 없습니다.', 404);
  const f = await files().get(r.signatureKey);
  ensure(f, '서명 파일을 찾을 수 없습니다.', 404);
  return new Response(f.body, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
