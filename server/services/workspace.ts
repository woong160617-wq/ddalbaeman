import type { SpaceInfo } from '@/domain/sharing';
import { supervisor } from '@/domain/staff';
import { all, first } from '../db';
import { presentOrders } from './orders/list';
import { attachFlights } from './flights/bookings';
import type {
  Member,
  Workspace,
  Order,
  Partner,
  Hub,
  Customer,
} from '@/domain/types';
export async function workspace(
  member: Member,
  compact = false,
): Promise<Workspace> {
  // Apply priority before LIMIT so completed history cannot crowd out today's work.
  const driverQuery = `SELECT p.*,CASE WHEN p.kind='driver' AND p.dailyLimit>0 THEN (SELECT count(*) FROM orders o WHERE o.driverId=p.id AND o.status<>'cancelled' AND
           (o.status<>'received' OR o.assignedAt>=strftime('%Y-%m-%dT%H:%M:%fZ','now',
             CASE h.timezone WHEN 'Asia/Shanghai' THEN '+8 hours' ELSE '+9 hours' END,'start of day',
             CASE h.timezone WHEN 'Asia/Shanghai' THEN '-8 hours' ELSE '-9 hours' END))) ELSE 0 END todayJobs
           FROM partners p LEFT JOIN hubs h ON h.id=p.hubId`;
  const activeFirst = `CASE WHEN status IN ('received','cancelled') THEN 1 ELSE 0 END,
    CASE WHEN status NOT IN ('received','cancelled') THEN deadline END, createdAt DESC, id DESC`;
  const [hubs, partners, customers, orders, members, spaces] =
    await Promise.all([
      all<Hub>('SELECT * FROM hubs ORDER BY active DESC, name'),
      member.role === 'admin'
        ? all<Partner>(`${driverQuery} ORDER BY p.active DESC,p.name`)
        : member.role === 'merchant'
          ? all<Partner>(
              'SELECT * FROM partners WHERE id=? OR id IN (SELECT driverId FROM orders WHERE merchantId=? AND driverId IS NOT NULL)',
              member.partnerId,
              member.partnerId,
            )
          : all<Partner>(`${driverQuery} WHERE p.id=?`, member.partnerId),
      member.role === 'driver'
        ? Promise.resolve([])
        : member.role === 'admin'
          ? all<Customer>(
              `SELECT * FROM customers ORDER BY updatedAt DESC ${compact ? 'LIMIT 50' : ''}`,
            )
          : all<Customer>(
              `SELECT * FROM customers WHERE merchantId=? ORDER BY updatedAt DESC ${compact ? 'LIMIT 50' : ''}`,
              member.partnerId,
            ),
      member.role === 'admin'
        ? all<Order>(
            `SELECT * FROM orders ORDER BY ${compact ? activeFirst : 'createdAt DESC'} LIMIT ${compact ? 100 : 1000}`,
          )
        : member.role === 'merchant'
          ? all<Order>(
              `SELECT * FROM orders WHERE merchantId=? ORDER BY ${compact ? activeFirst : 'createdAt DESC'} LIMIT ${compact ? 100 : 1000}`,
              member.partnerId,
            )
          : all<Order>(
              `SELECT * FROM orders WHERE driverId=? OR (status='pending' AND hubId=(SELECT hubId FROM partners WHERE id=?) AND deadline>?)
            ORDER BY CASE WHEN status IN ('received','cancelled') THEN 2 WHEN status='pending' THEN 1 ELSE 0 END,
            CASE WHEN status NOT IN ('received','cancelled') THEN deadline END, createdAt DESC, id DESC
            LIMIT ${compact ? 100 : 1000}`,
              member.partnerId,
              member.partnerId,
              new Date().toISOString(),
            ),
      member.role === 'admin'
        ? all<Member>('SELECT * FROM members ORDER BY role,name')
        : Promise.resolve([]),
      all<
        SpaceInfo & { id: string; address: string; phone: string }
      >(`SELECT s.id,s.opens,s.closes,s.accepting,s.capacity,s.address,s.phone,
      COALESCE((SELECT SUM(boxes) FROM space_reservations r WHERE r.spaceId=s.id AND r.releasedAt IS NULL),0) reserved
      FROM shared_spaces s WHERE s.status='approved'`),
    ]);
  const visible = presentOrders(member, orders);
  const privateStops = new Set(
    orders
      .filter(
        (o) =>
          member.role === 'driver' &&
          member.partnerId &&
          o.driverId === member.partnerId &&
          ['assigned', 'picked_up', 'arrived', 'issue'].includes(o.status),
      )
      .map((o) => o.hubId),
  );
  const spaceMap = new Map(spaces.map((s) => [s.id, s]));
  const visibleHubs = hubs.map((h) => {
    const slot = spaceMap.get(h.id);
    if (slot) {
      const { opens, closes, accepting, capacity, reserved } = slot;
      const sharing = { opens, closes, accepting, capacity, reserved };
      if (supervisor(member) || privateStops.has(h.id))
        return { ...h, sharing, address: slot.address, phone: slot.phone };
      return { ...h, sharing, kind: 'space' as const, address: '', phone: '' };
    }
    if (
      h.kind === 'warehouse' ||
      member.role === 'admin' ||
      privateStops.has(h.id)
    )
      return h;
    return { ...h, kind: 'space' as const, address: '', phone: '' };
  });
  return {
    member,
    hubs: visibleHubs,
    partners,
    customers,
    orders: await attachFlights(member, visible),
    members,
    local: member.email.endsWith('@sites.test'),
  };
}
export async function orderById(id: string) {
  return first<Order>('SELECT * FROM orders WHERE id=?', id);
}
