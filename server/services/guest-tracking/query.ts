import { ensure } from '@/domain/validation';
import { phoneDigits } from '@/domain/waybills/validation';
import type { GuestTracking } from '@/domain/waybills/types';
import { masterStages } from '@/domain/tracking';
import { all, first, now } from '@/server/db';
import { trackingLimit, refundCorrectAttempt } from './limits';
import { externalTimeline, externalTimelineLabel } from '../integrations/query';
export async function guestTracking(
  request: Request,
  data: Record<string, unknown>,
): Promise<GuestTracking> {
  // CF-Connecting-IP is provided by the trusted ingress. Never accept a client-supplied IP in the body.
  await trackingLimit(
    'ip',
    request.headers.get('cf-connecting-ip') || 'unavailable',
    30,
  );
  ensure(
    typeof data.token === 'string' &&
      /^[a-f0-9-]{36}$/.test(data.token) &&
      typeof data.last4 === 'string' &&
      /^\d{4}$/.test(data.last4),
    'QR 코드와 전화번호 끝 4자리를 확인하세요.',
    400,
  );
  const key = await trackingLimit('code', data.token, 5);
  const order = await first<{
    id: string;
    reference: string;
    customerName: string;
    customerPhone: string;
    status: string;
    boxes: number;
    pickedCount: number;
    receivedCount: number;
    createdAt: string;
  }>(
    'SELECT id,reference,customerName,customerPhone,status,boxes,pickedCount,receivedCount,createdAt FROM orders WHERE qrToken=?',
    data.token,
  );
  ensure(
    order &&
      phoneDigits(order.customerPhone).length >= 7 &&
      phoneDigits(order.customerPhone).slice(-4) === data.last4,
    'QR 코드 또는 전화번호가 일치하지 않습니다.',
    403,
  );
  await refundCorrectAttempt(key);
  const [flight, scans, delivery, destination] = await Promise.all([
    first<{
      id: string;
      code: string;
      origin: string;
      destination: string;
      masterNumber: string;
      stage: string;
    }>(
      "SELECT f.id,f.code,f.origin,f.destination,COALESCE(m.masterNumber,'') masterNumber,m.stage FROM shipment_flights b JOIN flights f ON f.id=b.flightId LEFT JOIN flight_masters m ON m.flightId=f.id WHERE b.orderId=?",
      order.id,
    ),
    all<{ stage: string; at: string; n: number }>(
      'SELECT stage,MAX(createdAt) at,COUNT(*) n FROM scans WHERE orderId=? GROUP BY stage',
      order.id,
    ),
    first<{ status: string; deliveredAt: string }>(
      'SELECT status,deliveredAt FROM deliveries WHERE orderId=?',
      order.id,
    ),
    first<{ n: number; at: string }>(
      'SELECT COUNT(*) n,MAX(createdAt) at FROM delivery_scans WHERE orderId=?',
      order.id,
    ),
  ]);
  const receipts = await all<{ createdAt: string; n: number }>(
    'SELECT r.createdAt,COUNT(i.id) n FROM delivery_receipts r JOIN receipt_items i ON i.receiptId=r.id WHERE r.orderId=? GROUP BY r.id ORDER BY r.createdAt',
    order.id,
  );
  const confirmedCount =
    delivery?.status === 'delivered'
      ? order.boxes
      : receipts.reduce((sum, r) => sum + r.n, 0);
  const timeline: GuestTracking['timeline'] = [
    { label: '발송 접수', at: order.createdAt },
  ];
  const moves = await all<{
    sourceCode: string;
    targetCode: string;
    createdAt: string;
  }>(
    'SELECT c.sourceCode,c.targetCode,c.createdAt FROM route_change_items i JOIN route_changes c ON c.id=i.changeId WHERE i.orderId=? ORDER BY c.createdAt',
    order.id,
  );
  for (const m of moves)
    timeline.push({
      label: '항편 이월 · ' + m.sourceCode + ' → ' + m.targetCode,
      at: m.createdAt,
    });
  for (const s of scans)
    timeline.push({
      label:
        s.stage === 'pickup'
          ? s.n === order.boxes
            ? '픽업 완료'
            : '픽업 스캔 중'
          : s.n === order.boxes
            ? '입고 마감 완료'
            : '입고 스캔 중',
      at: s.at,
      count: s.n,
    });
  if (flight) {
    const events = await all<{ stage: string; occurredAt: string }>(
      'SELECT stage,occurredAt FROM master_events WHERE flightId=? ORDER BY occurredAt LIMIT 100',
      flight.id,
    );
    for (const event of events)
      timeline.push({
        label:
          masterStages.find((s) => s.value === event.stage)?.label ||
          '항편 처리',
        at: event.occurredAt,
      });
  }
  if (destination?.n)
    timeline.push({
      label: '배송지 스캔',
      at: destination.at,
      count: destination.n,
    });
  if (delivery?.status === 'delivered')
    timeline.push({ label: '수취 확인 · 배송 완료', at: delivery.deliveredAt });
  for (const r of receipts)
    timeline.push({ label: '박스 수취 확인', at: r.createdAt, count: r.n });
  timeline.sort((a, b) => b.at.localeCompare(a.at));
  const canonicalStatus = timeline[0]?.label || '발송 접수';
  timeline.push(
    ...(await externalTimeline(order.id, flight?.id)).map((e) => ({
      label: externalTimelineLabel(e.stage),
      at: e.occurredAt,
    })),
  );
  timeline.sort((a, b) => b.at.localeCompare(a.at));
  const warning = flight
    ? await first<{ n: number }>(
        "SELECT COUNT(*) n FROM flight_alerts WHERE flightId=? AND status='active'",
        flight.id,
      )
    : null;
  return {
    reference: order.reference,
    recipient: Array.from(order.customerName).slice(0, 1).join('') + '**',
    status:
      order.status === 'cancelled'
        ? '발송 취소'
        : order.status === 'issue'
          ? '확인 필요'
          : canonicalStatus,
    boxes: order.boxes,
    pickedCount: order.pickedCount,
    receivedCount: order.receivedCount,
    deliveredCount: destination?.n || 0,
    confirmedCount,
    remainingCount: order.boxes - confirmedCount,
    flight: flight?.code || '',
    route: flight ? `${flight.origin} → ${flight.destination}` : '',
    master: flight?.masterNumber || '',
    signed: delivery?.status === 'delivered',
    timeline,
    warnings: warning?.n
      ? ['항편 확인사항이 있습니다. 발송 업체에 문의해 주세요.']
      : [],
    checkedAt: now(),
  };
}
