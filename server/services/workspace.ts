import { all, first } from '../db';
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
  const [hubs, partners, customers, orders, members] = await Promise.all([
    all<Hub>('SELECT * FROM hubs ORDER BY active DESC, name'),
    member.role === 'admin'
      ? all<Partner>('SELECT * FROM partners ORDER BY active DESC,name')
      : member.role === 'merchant'
        ? all<Partner>(
            'SELECT * FROM partners WHERE id=? OR id IN (SELECT driverId FROM orders WHERE merchantId=? AND driverId IS NOT NULL)',
            member.partnerId,
            member.partnerId,
          )
        : all<Partner>('SELECT * FROM partners WHERE id=?', member.partnerId),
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
          `SELECT * FROM orders ORDER BY ${compact ? "CASE WHEN status IN ('received','cancelled') THEN 1 ELSE 0 END,deadline" : 'createdAt DESC'} LIMIT ${compact ? 100 : 1000}`,
        )
      : member.role === 'merchant'
        ? all<Order>(
            `SELECT * FROM orders WHERE merchantId=? ORDER BY ${compact ? "CASE WHEN status IN ('received','cancelled') THEN 1 ELSE 0 END,deadline" : 'createdAt DESC'} LIMIT ${compact ? 100 : 1000}`,
            member.partnerId,
          )
        : all<Order>(
            `SELECT * FROM orders WHERE driverId=? OR (status='pending' AND hubId=(SELECT hubId FROM partners WHERE id=?)) ORDER BY deadline LIMIT ${compact ? 100 : 1000}`,
            member.partnerId,
            member.partnerId,
          ),
    member.role === 'admin'
      ? all<Member>('SELECT * FROM members ORDER BY role,name')
      : Promise.resolve([]),
  ]);
  // Unclaimed offers expose cargo and destination, but never customer contact or QR secrets.
  const visible = orders.map((o) =>
    member.role === 'driver' && o.driverId !== member.partnerId
      ? {
          ...o,
          customerName: '배차 후 확인',
          customerPhone: '',
          customerAddress: '',
          pickupPhone: '',
          qrToken: '',
          notes: '',
          issue: '',
          pickupAddress: o.pickupAddress.split(' ').slice(0, 2).join(' '),
        }
      : o,
  );
  return {
    member,
    hubs,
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
