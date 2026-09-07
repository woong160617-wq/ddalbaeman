import type { Member } from '@/domain/types';
import type { Consol, MoveInput } from '@/domain/consols/types';
import { moveInput, validateRoute } from '@/domain/consols/validation';
import { admin } from '@/server/auth';
import { all, first, now } from '@/server/db';
import { ensure } from '@/domain/validation';
import { getFlight, selectedOrders } from './common';
import { projectedCapacity } from '../capacity/query';
export async function prepareMove(member: Member, input: MoveInput) {
  admin(member);
  const [source, target, orders] = await Promise.all([
    getFlight(input.sourceFlightId),
    getFlight(input.targetFlightId),
    selectedOrders(input.orderIds),
  ]);
  validateRoute(source, target, now());
  ensure(
    orders.every(
      (o) =>
        o.flightId === source.id &&
        o.status !== 'cancelled' &&
        !o.deliveryId &&
        !o.pendingMeasurement &&
        o.consolStatus !== 'loaded' &&
        o.pickupAt < target.cutoffAt,
    ),
    '원항편의 미탑재 오더를 선택하세요. 탑재 확인·최종 배송 배정·실측 승인 대기 건은 먼저 처리해야 합니다.',
    409,
  );
  const [sourceMaster, targetMaster, groups, costs, invoice, history] =
    await Promise.all([
      first<{ masterNumber: string; revision: string }>(
        'SELECT masterNumber,revision FROM flight_masters WHERE flightId=?',
        source.id,
      ),
      first<{ masterNumber: string; revision: string; stage: string }>(
        'SELECT masterNumber,revision,stage FROM flight_masters WHERE flightId=?',
        target.id,
      ),
      all<Consol>(
        'SELECT * FROM consols WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id',
        JSON.stringify([
          ...new Set(orders.map((o) => o.consolId).filter(Boolean)),
        ]),
      ),
      all<{ currency: string; amount: number; count: number }>(
        `SELECT c.currency,sum(a.amount) amount,count(DISTINCT c.id) count FROM cost_allocations a JOIN cost_entries c ON c.allocationId=a.runId AND c.status='posted' WHERE a.orderId IN (SELECT value FROM json_each(?)) GROUP BY c.currency ORDER BY c.currency`,
        JSON.stringify(input.orderIds),
      ),
      first<{ n: number }>(
        'SELECT count(DISTINCT invoiceId) n FROM invoice_lines WHERE activeKey IS NOT NULL AND orderId IN (SELECT value FROM json_each(?))',
        JSON.stringify(input.orderIds),
      ),
      first<{ n: number }>(
        'SELECT max(n) n FROM (SELECT count(*) n FROM route_change_items WHERE orderId IN (SELECT value FROM json_each(?)) GROUP BY orderId)',
        JSON.stringify(input.orderIds),
      ),
    ]);
  ensure(
    !targetMaster || targetMaster.stage === 'registered',
    '출발한 마스터에는 이월할 수 없습니다.',
    409,
  );
  ensure(
    (history?.n || 0) < 100,
    '한 오더의 이월 이력은 100회까지 가능합니다.',
    422,
  );
  const alert = await first<{ n: number }>(
    "SELECT count(*) n FROM flight_alerts WHERE flightId=? AND status='active'",
    target.id,
  );
  const capacity = await projectedCapacity(target.id,input.orderIds);
  const snapshot = {
    capacity,
    input,
    sourceRevision: source.revision,
    targetRevision: target.revision,
    orders,
    groups,
    costs,
    sourceMaster,
    targetMaster,
    invoiceCount: invoice?.n || 0,
  };
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(snapshot)),
  );
  const token = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const preview = {
    capacity,
    token,
    source,
    target,
    orders: orders.map(
      ({
        id,
        reference,
        merchantName,
        boxes,
        weight,
        status,
        deadline,
        consolNumber,
      }) => ({
        id,
        reference,
        merchantName,
        boxes,
        weight,
        status,
        deadline,
        consolNumber,
      }),
    ),
    costs,
    invoiceCount: invoice?.n || 0,
    sourceMaster: sourceMaster?.masterNumber || '',
    targetMaster: targetMaster?.masterNumber || '',
    alertCount: alert?.n || 0,
  };
  return { preview, orders, groups, source, target };
}
export async function previewMove(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  return (await prepareMove(member, moveInput(data))).preview;
}
