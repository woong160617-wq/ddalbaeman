import type { Member, Order, Partner } from '@/domain/types';
import { localInput } from '@/domain/orders';
import { staffTask } from '@/domain/staff';
import {
  blocked,
  blockedText,
  carryLimits,
  carryMode,
  carryRoom,
  chooseDriver,
  type DriverLoad,
} from '@/domain/dispatch';
import { ensure, text, date } from '@/domain/validation';
import { admin, canOperate, ownOrder } from '../auth';
import { database, first, all, id, now, statement } from '../db';
async function mutate(
  member: Member,
  order: Order,
  values: Record<string, unknown>,
  action: string,
  detail: string,
  condition = '1=1',
  args: unknown[] = [],
) {
  const mutation = id();
  const fields = { ...values, updatedAt: now(), lastMutation: mutation };
  if (values.status === 'cancelled') {
    condition +=
      ' AND NOT EXISTS(SELECT 1 FROM consol_items WHERE activeKey=orders.id)';
    condition +=
      " AND NOT EXISTS(SELECT 1 FROM cost_allocations a JOIN cost_entries c ON c.allocationId=a.runId WHERE a.orderId=orders.id AND c.status='posted')";
    condition +=
      " AND NOT EXISTS(SELECT 1 FROM measurement_reviews m WHERE m.orderId=orders.id AND m.status IN ('pending','approved'))";
    condition +=
      ' AND NOT EXISTS(SELECT 1 FROM invoice_lines l WHERE l.orderId=orders.id AND l.activeKey IS NOT NULL)';
  }
  if ('driverId' in values && values.driverId !== order.driverId) {
    condition +=
      " AND NOT EXISTS(SELECT 1 FROM invoice_lines l WHERE l.activeKey=orders.id||':payable')";
    condition +=
      " AND NOT EXISTS(SELECT 1 FROM shipment_flights b JOIN flights f ON f.id=b.flightId WHERE b.orderId=orders.id AND f.status IN ('departed','cancelled'))";
  }
  const result = await database().batch([
    statement(
      `UPDATE orders SET ${Object.keys(fields)
        .map((k) => `${k}=?`)
        .join(',')} WHERE id=? AND lastMutation=? AND (${condition})`,
      ...Object.values(fields),
      order.id,
      order.lastMutation,
      ...args,
    ),
    statement(
      'INSERT INTO events (id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM orders WHERE id=? AND lastMutation=?)',
      id(),
      order.id,
      member.name,
      action,
      detail,
      now(),
      order.id,
      mutation,
    ),
  ]);
  ensure(
    result[0].meta.changes > 0,
    '오더·기사 조건이 변경되었거나 정산·실측·원가 배부 기록이 있습니다. 관련 명세서와 원가 배부를 먼저 확인하세요.',
    409,
  );
  return { id: order.id };
}
async function assign(
  member: Member,
  order: Order,
  driverId: string,
  eta?: string,
  automatic = false,
) {
  ensure(
    order.status === 'pending' ||
      (member.role === 'admin' &&
        order.status === 'assigned' &&
        order.pickedCount === 0),
    '배차 대기 또는 인수 전 오더만 배차할 수 있습니다.',
    409,
  );
  const driver = await first<Partner>(
    "SELECT * FROM partners WHERE id=? AND kind='driver' AND active=1 AND available=1",
    driverId,
  );
  ensure(driver, '운행 가능한 기사를 선택하세요.');
  ensure(
    driver.hubId === order.hubId,
    '기사의 지정 입고지와 오더 입고지가 다릅니다.',
  );
  ensure(
    Date.parse(order.deadline) > Date.now(),
    '마감시간이 지났습니다. 관리자가 시간을 변경해야 합니다.',
  );
  // A manager who assigns by hand has seen the load; a courier's own claim and
  // automatic assignment also respect what the courier's way of moving can carry.
  const limit =
    member.role === 'admin' && !automatic
      ? null
      : carryLimits[carryMode(driver.mode) || 'car'];
  const held = await first<{ boxes: number; weight: number }>(
    "SELECT COALESCE(SUM(boxes),0) boxes,COALESCE(SUM(weight),0) weight FROM orders WHERE driverId=? AND id<>? AND status IN ('assigned','picked_up','arrived','issue')",
    driverId,
    order.id,
  );
  const stop = blocked(
    order,
    carryRoom(
      { capacity: driver.capacity, mode: limit ? driver.mode : '' },
      held || { boxes: 0, weight: 0 },
    ),
  );
  ensure(!stop, stop ? blockedText[stop] : '', 409);
  if (eta) {
    ensure(
      eta > now() && eta <= order.deadline && eta >= order.pickupAt,
      '예상 도착시간은 현재·픽업 준비시간 이후, 마감시간 이내여야 합니다.',
    );
  }
  if (eta) {
    const space = await first<{ opens: string; timezone: string }>(
      'SELECT opens,timezone FROM shared_spaces WHERE id=?',
      order.hubId,
    );
    if (space)
      ensure(
        localInput(eta, space.timezone) >=
          localInput(order.deadline, space.timezone).slice(0, 11) + space.opens,
        '마감일의 집하지 운영 시간 안에 도착해야 합니다.',
      );
  }
  return mutate(
    member,
    order,
    {
      driverId,
      status: 'assigned',
      ...(driverId !== order.driverId ? { assignedAt: now() } : {}),
    },
    '기사 배차',
    `${driver.name}${eta ? ' · 예상 입고 ' + eta : ''}`,
    `EXISTS (SELECT 1 FROM partners p WHERE p.id=? AND p.active=1 AND p.available=1 AND p.hubId=orders.hubId ${automatic ? 'AND p.dailyLimit=0' : ''} AND MIN(p.capacity,?)>=orders.boxes+COALESCE((SELECT SUM(o.boxes) FROM orders o WHERE o.driverId=p.id AND o.id<>orders.id AND o.status IN ('assigned','picked_up','arrived','issue')),0)
      AND (? IS NULL OR ?*1000>=ROUND((orders.weight+COALESCE((SELECT SUM(o.weight) FROM orders o WHERE o.driverId=p.id AND o.id<>orders.id AND o.status IN ('assigned','picked_up','arrived','issue')),0))*1000)))`,
    [
      driverId,
      limit?.boxes ?? driver.capacity,
      limit?.kg ?? null,
      limit?.kg ?? null,
    ],
  );
}
export async function orderAction(
  member: Member,
  order: Order,
  data: Record<string, unknown>,
) {
  const action = text(data.action, '작업');
  ensure(
    staffTask(
      member,
      action === 'cancel'
        ? ['reception']
        : ['assign', 'autoAssign', 'reschedule'].includes(action)
          ? ['dispatch']
          : ['warehouse', 'dispatch'],
    ),
    '담당 업무 권한이 없습니다.',
    403,
  );
  if (action === 'claim') {
    ensure(member.role === 'driver', '기사만 직접 배차받을 수 있습니다.', 403);
    ensure(
      order.status === 'pending',
      '이미 배차되었거나 마감된 오더입니다.',
      409,
    );
    return assign(
      member,
      order,
      member.partnerId!,
      date(data.eta, '예상 입고시간'),
    );
  }
  if (action === 'assign') {
    admin(member);
    return assign(member, order, text(data.driverId, '기사'));
  }
  if (action === 'autoAssign') {
    admin(member);
    // One trip for several orders first, then the courier left with most room.
    const driver = chooseDriver(
      order,
      await all<DriverLoad>(
        `SELECT p.id,p.capacity,p.mode,COALESCE(SUM(o.boxes),0) boxes,COALESCE(SUM(o.weight),0) weight,COUNT(o.id) jobs,
         COALESCE(SUM(o.status='assigned' AND o.pickedCount<o.boxes AND o.merchantId=? AND o.pickupAddress=?),0) samePickup
         FROM partners p LEFT JOIN orders o ON o.driverId=p.id AND o.id<>? AND o.status IN ('assigned','picked_up','arrived','issue')
         WHERE p.kind='driver' AND p.dailyLimit=0 AND p.active=1 AND p.available=1 AND p.hubId=? GROUP BY p.id`,
        order.merchantId,
        order.pickupAddress,
        order.id,
        order.hubId,
      ),
    );
    ensure(
      driver,
      '같은 입고지에서 물량을 실을 수 있는 운행 중 기사가 없습니다.',
    );
    return assign(member, order, driver.id, undefined, true);
  }
  ownOrder(member, order);
  if (action === 'cancel') {
    ensure(member.role !== 'driver', '기사는 취소할 수 없습니다.', 403);
    ensure(
      ['pending', 'assigned'].includes(order.status) && order.pickedCount === 0,
      '인수 전 오더만 취소할 수 있습니다.',
    );
    return mutate(
      member,
      order,
      { status: 'cancelled' },
      '오더 취소',
      text(data.reason, '취소 사유', 500),
    );
  }
  if (action === 'arrive') {
    canOperate(member, order);
    ensure(
      order.status === 'picked_up' && order.pickedCount === order.boxes,
      '모든 박스 인수를 완료한 뒤 도착 처리하세요.',
    );
    return mutate(
      member,
      order,
      { status: 'arrived' },
      '입고지 도착',
      '창고 검수 대기',
    );
  }
  if (action === 'issue') {
    canOperate(member, order);
    ensure(
      !['received', 'cancelled', 'pending', 'issue'].includes(order.status),
      '현재 상태에서는 이상을 접수할 수 없습니다.',
    );
    const reason = text(data.reason, '이상 내용', 500);
    return mutate(
      member,
      order,
      { status: 'issue', resumeStatus: order.status, issue: reason },
      '이상 접수',
      reason,
    );
  }
  if (action === 'resolve') {
    admin(member);
    ensure(
      order.status === 'issue' && order.resumeStatus,
      '처리할 이상 건이 없습니다.',
    );
    return mutate(
      member,
      order,
      { status: order.resumeStatus, resumeStatus: null, issue: '' },
      '이상 해결',
      text(data.reason, '조치 내용', 500),
    );
  }
  if (action === 'reschedule') {
    admin(member);
    ensure(
      !(await first(
        'SELECT orderId FROM shipment_flights WHERE orderId=?',
        order.id,
      )),
      '항편 오더의 마감은 항편 관리에서 함께 변경하세요.',
      409,
    );
    ensure(
      !['received', 'cancelled'].includes(order.status),
      '완료된 오더는 변경할 수 없습니다.',
    );
    const deadline = date(data.deadline, '새 마감시간');
    ensure(
      deadline > now() && deadline > order.pickupAt,
      '마감시간은 현재·픽업 준비시간 이후여야 합니다.',
    );
    return mutate(
      member,
      order,
      { deadline },
      '마감시간 변경',
      `${deadline} · ${text(data.reason, '변경 사유', 500)}`,
    );
  }
  ensure(false, '지원하지 않는 작업입니다.');
}
