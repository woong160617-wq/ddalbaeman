import type { Member } from '@/domain/types';
import type { Flight } from '@/domain/flights';
import type {
  Supplier,
  AllocationInput,
  AllocationTarget,
  CostInput,
} from '@/domain/costs/types';
import { allocateCost } from '@/domain/costs/allocate';
import { costInput } from '@/domain/costs/validation';
import { admin } from '@/server/auth';
import { all, first } from '@/server/db';
import { ensure } from '@/domain/validation';
import { currentCharges } from '../remeasurements/query';
export async function costTargets(flightId: string, input: AllocationInput) {
  if (input.method === 'unallocated') return [];
  const rows = await all<AllocationTarget>(
    `SELECT o.id orderId,o.merchantId,o.merchantName,o.reference,o.weight,o.boxes,o.lastMutation revision FROM orders o JOIN shipment_flights b ON b.orderId=o.id WHERE b.flightId=? AND o.status!='cancelled' ${input.scope === 'selected' ? 'AND o.id IN (SELECT value FROM json_each(?))' : ''} ORDER BY o.id LIMIT 1001`,
    flightId,
    ...(input.scope === 'selected' ? [JSON.stringify(input.orderIds)] : []),
  );
  ensure(
    input.scope !== 'selected' || rows.length === input.orderIds.length,
    '같은 항편의 취소되지 않은 오더만 선택하세요.',
    409,
  );
  ensure(
    rows.length > 0 && rows.length <= 1000,
    '배부 대상은 1~1,000건입니다. 선택 오더로 나누어 등록하거나 미배부로 보관하세요.',
    422,
  );
  const measured = await currentCharges(rows.map((o) => o.orderId));
  return rows.map((o) => ({
    ...o,
    weight: measured.get(o.orderId)?.weight?.actualKg ?? o.weight,
  }));
}
export async function prepareCost(
  member: Member,
  input: CostInput,
  allowInactiveSupplier = false,
) {
  admin(member);
  const [supplier, flight] = await Promise.all([
    first<Supplier>(
      'SELECT * FROM cost_suppliers WHERE id=?',
      input.supplierId,
    ),
    first<Flight>('SELECT * FROM flights WHERE id=?', input.flightId),
  ]);
  ensure(
    supplier && (supplier.active === 1 || allowInactiveSupplier),
    '사용 가능한 공급처를 선택하세요.',
    409,
  );
  ensure(flight, '항편을 선택하세요.', 404);
  const targets = await costTargets(flight.id, input),
    allocations = allocateCost(input.amount, input.method, targets);
  const snapshot = {
    input,
    supplierRevision: supplier.revision,
    flightRevision: flight.revision,
    targets,
  };
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(snapshot)),
  );
  const token = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return { input, token, targets, allocations, supplier, flight };
}
export async function previewCost(
  member: Member,
  data: Record<string, unknown>,
) {
  admin(member);
  const p = await prepareCost(member, costInput(data));
  return {
    input: p.input,
    token: p.token,
    allocations: p.allocations,
    supplierName: p.supplier.name,
    flightCode: p.flight.code,
    targetCount: p.targets.length,
  };
}
export function allocationGuard(
  flightId: string,
  input: AllocationInput,
  targets: AllocationTarget[],
) {
  const sql = `(SELECT count(*) FROM orders o JOIN shipment_flights b ON b.orderId=o.id JOIN json_each(?) j ON o.id=json_extract(j.value,'$.orderId') AND o.lastMutation=json_extract(j.value,'$.revision') WHERE b.flightId=? AND o.status!='cancelled')=?`;
  const values: unknown[] = [
    JSON.stringify(
      targets.map((t) => ({ orderId: t.orderId, revision: t.revision })),
    ),
    flightId,
    targets.length,
  ];
  return input.scope === 'flight' && input.method !== 'unallocated'
    ? {
        sql:
          sql +
          " AND (SELECT count(*) FROM orders o JOIN shipment_flights b ON b.orderId=o.id WHERE b.flightId=? AND o.status!='cancelled')=?",
        values: [...values, flightId, targets.length],
      }
    : { sql, values };
}
