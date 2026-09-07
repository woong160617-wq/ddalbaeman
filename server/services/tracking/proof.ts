import type { Member } from '@/domain/types';
import { ensure, text, uuid } from '@/domain/validation';
import { validateSignature, signatureSvg } from '@/domain/signature';
import { parcelSelection } from '@/domain/parcels';
import { database, files, first, all, id, now, statement } from '@/server/db';
import { trackingAccess, canDeliver } from './access';
export async function completeDelivery(
  member: Member,
  orderId: string,
  data: Record<string, unknown>,
) {
  const { order, delivery } = await trackingAccess(member, orderId);
  ensure(
    delivery && canDeliver(member, delivery),
    '지정된 최종 배송 담당자 또는 관리자만 완료할 수 있습니다.',
    403,
  );
  const requestId = uuid(data.requestId),
    recipientName = text(data.recipientName, '수취인 이름', 100);
  ensure(
    data.recipientConfirmed === true,
    '수취인의 물품 수령과 직접 서명을 확인하세요.',
  );
  const svg = signatureSvg(validateSignature(data.strokes)),
    digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(svg),
    );
  const signatureHash = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const prior = await first<{
    orderId: string;
    recipientName: string;
    signatureHash: string;
    parcels: string;
    actorId: string;
  }>('SELECT * FROM delivery_receipts WHERE id=?', requestId);
  if (prior) {
    ensure(
      prior.orderId === orderId &&
        prior.actorId === member.id &&
        prior.recipientName === recipientName &&
        prior.signatureHash === signatureHash &&
        (data.parcels === undefined ||
          prior.parcels ===
            JSON.stringify(parcelSelection(data.parcels, order.boxes))),
      '이미 다른 내용으로 처리된 수취 확인입니다.',
      409,
    );
    return { id: orderId };
  }
  if (delivery.status === 'delivered') {
    ensure(
      delivery.requestId === requestId &&
        delivery.recipientName === recipientName &&
        delivery.signatureHash === signatureHash,
      '이미 배송 완료된 오더입니다.',
      409,
    );
    return { id: orderId };
  }
  if (data.parcels === undefined)
    ensure(
      order.status === 'received' && delivery.scannedCount === order.boxes,
      '입고 마감 및 배송지 전체 박스 스캔을 완료하세요.',
      409,
    );
  const pending = await all<{ parcel: number }>(
    'SELECT s.parcel FROM delivery_scans s WHERE s.orderId=? AND NOT EXISTS(SELECT 1 FROM receipt_items i WHERE i.orderId=s.orderId AND i.parcel=s.parcel) ORDER BY parcel',
    orderId,
  );
  const parcels = parcelSelection(
    data.parcels === undefined ? pending.map((p) => p.parcel) : data.parcels,
    order.boxes,
  );
  ensure(
    !['issue', 'cancelled'].includes(order.status) &&
      parcels.every((p) => pending.some((s) => s.parcel === p)),
    '배송지 스캔 후 아직 서명하지 않은 박스를 선택하세요.',
    409,
  );
  ensure(
    delivery.revision === data.revision,
    '배송 정보가 변경되었습니다. 새로고침하세요.',
    409,
  );
  const storageKey = 'delivery-proof/' + orderId + '/' + id() + '.svg',
    stamp = now(),
    revision = id(),
    selection = JSON.stringify(parcels);
  await files().put(storageKey, svg, {
    httpMetadata: { contentType: 'image/svg+xml' },
  });
  try {
    const r = await database().batch([
      statement(
        "INSERT INTO delivery_receipts(id,orderId,recipientName,signatureKey,signatureHash,parcels,actorId,createdAt) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM deliveries d JOIN orders o ON o.id=d.orderId WHERE d.orderId=? AND d.revision=? AND d.driverId=? AND d.status='in_transit' AND o.status NOT IN ('issue','cancelled')) AND (SELECT count(*) FROM json_each(?) j JOIN delivery_scans s ON s.parcel=j.value AND s.orderId=? JOIN scans p ON p.orderId=s.orderId AND p.parcel=s.parcel AND p.stage='receive' WHERE NOT EXISTS(SELECT 1 FROM receipt_items i WHERE i.orderId=s.orderId AND i.parcel=s.parcel))=?",
        requestId,
        orderId,
        recipientName,
        storageKey,
        signatureHash,
        selection,
        member.id,
        stamp,
        orderId,
        delivery.revision,
        delivery.driverId,
        selection,
        orderId,
        parcels.length,
      ),
      statement(
        'INSERT INTO receipt_items(id,receiptId,orderId,parcel) SELECT lower(hex(randomblob(16))),?,?,value FROM json_each(?) WHERE EXISTS(SELECT 1 FROM delivery_receipts WHERE id=? AND signatureKey=?)',
        requestId,
        orderId,
        selection,
        requestId,
        storageKey,
      ),
      statement(
        "UPDATE deliveries SET status=CASE WHEN (SELECT count(*) FROM receipt_items WHERE orderId=?)=(SELECT boxes FROM orders WHERE id=?) THEN 'delivered' ELSE 'in_transit' END,recipientName=?,signatureKey=?,signatureType='image/svg+xml',signatureHash=?,deliveredAt=CASE WHEN (SELECT count(*) FROM receipt_items WHERE orderId=?)=(SELECT boxes FROM orders WHERE id=?) THEN ? ELSE NULL END,completedBy=?,requestId=?,updatedAt=?,revision=? WHERE orderId=? AND EXISTS(SELECT 1 FROM delivery_receipts WHERE id=? AND signatureKey=?)",
        orderId,
        orderId,
        recipientName,
        storageKey,
        signatureHash,
        orderId,
        orderId,
        stamp,
        member.id,
        requestId,
        stamp,
        revision,
        orderId,
        requestId,
        storageKey,
      ),
      statement(
        "INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,CASE WHEN d.status='delivered' THEN '배송 완료 · 수취인 서명' ELSE '부분 배송 · 수취인 서명' END,?,? FROM deliveries d WHERE d.orderId=? AND d.revision=?",
        id(),
        orderId,
        member.name,
        recipientName + ' · ' + parcels.join(', ') + '번 박스 수령',
        stamp,
        orderId,
        revision,
      ),
    ]);
    ensure(
      r[0].meta.changes === 1,
      '박스 수취 또는 배송 담당 정보가 변경되었습니다.',
      409,
    );
  } catch (e) {
    const saved = await first<{ signatureKey: string }>(
      'SELECT signatureKey FROM delivery_receipts WHERE id=?',
      requestId,
    );
    if (saved?.signatureKey === storageKey) return { id: orderId };
    await files().delete(storageKey);
    if (String(e).includes('UNIQUE constraint'))
      ensure(false, '다른 요청에서 이미 수취 확인한 박스입니다.', 409);
    throw e;
  }
  return { id: orderId };
}
export async function deliveryProof(member: Member, orderId: string) {
  const { delivery } = await trackingAccess(member, orderId);
  ensure(
    delivery?.status === 'delivered' && delivery.signatureKey,
    '배송 완료 서명이 없습니다.',
    404,
  );
  const proof = await files().get(delivery.signatureKey);
  ensure(proof, '서명 파일을 찾을 수 없습니다.', 404);
  return new Response(proof.body, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Content-Disposition': 'inline; filename="delivery-signature.svg"',
    },
  });
}
