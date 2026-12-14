import type { Member } from './types';
export const staffProfiles = [
  { value: 'reception', label: '접수 담당' },
  { value: 'warehouse', label: '창고 담당' },
  { value: 'dispatch', label: '배차 담당' },
  { value: 'accounting', label: '회계 담당' },
  { value: 'supervisor', label: '업무 총괄' },
] as const;
export type StaffProfile = (typeof staffProfiles)[number]['value'] | 'owner';
export function supervisor(m: Member) {
  return (
    m.role === 'admin' && ['owner', 'supervisor'].includes(m.staffProfile || '')
  );
}
export function financialAccess(m: Member) {
  return m.role !== 'admin' || supervisor(m) || m.staffProfile === 'accounting';
}
export function staffTask(m: Member, profiles: StaffProfile[]) {
  return (
    m.role !== 'admin' ||
    supervisor(m) ||
    profiles.includes(m.staffProfile || 'reception')
  );
}
export function staffRouteAllowed(m: Member, route: string) {
  if (m.role !== 'admin' || supervisor(m)) return true;
  const p = m.staffProfile || 'reception',
    [method, path] = route.split(' '),
    read = method === 'GET';
  if (!path) return false;
  if (
    [
      '/api/workspace',
      '/api/device-session',
      '/api/registration',
      '/api/staff',
    ].includes(path)
  )
    return read;
  if (path === '/api/trip-location') return read && p === 'dispatch';
  if (path === '/api/robots') return p === 'dispatch';
  if (path.startsWith('/api/approvals')) return true;
  if (path.startsWith('/api/integrations'))
    return p === 'dispatch' || (read && ['reception', 'warehouse'].includes(p));
  if (path.startsWith('/api/external-notices')) return true;
  if (path.startsWith('/api/hardware'))
    return (
      read ||
      p === 'warehouse' ||
      (p === 'reception' && path !== '/api/hardware')
    );
  if (path === '/api/flight-capacity') return read || p === 'dispatch';
  if (path.startsWith('/api/mappings'))
    return ['reception', 'warehouse'].includes(p);
  if (path.startsWith('/api/customs') || path.endsWith('/customs'))
    return ['reception', 'warehouse', 'accounting'].includes(p);
  if (/^\/api\/credit(\/|$)/.test(path))
    return (
      p === 'accounting' ||
      (p === 'reception' && (read || path === '/api/credit/requests/[id]'))
    );
  if (/^\/api\/(billing|settlements|costs|credit|ledger)(\/|$)/.test(path))
    return p === 'accounting';
  if (path.includes('/contracts') || path.endsWith('/rates'))
    return p === 'accounting';
  if (path === '/api/flights/[id]' && read) return p === 'accounting';
  if (/^\/api\/(members|registrations|invites|ops|demo)(\/|$)/.test(path))
    return false;
  if (path === '/api/directory/[kind]') return false; // resolved kind is checked by its handler
  if (path === '/api/directory/customers') return p === 'reception';
  if (path === '/api/directory/partners') return p === 'dispatch';
  if (path === '/api/customers') return p === 'reception';
  if (path === '/api/orders/summary') return read;
  if (path === '/api/orders') return read || p === 'reception';
  if (path === '/api/orders/[id]')
    return read || ['reception', 'dispatch', 'warehouse'].includes(p);
  if (
    /^\/api\/(packing|packing-exports|bulk-orders)(\/|$)/.test(path) ||
    path.includes('/packing')
  )
    return ['reception', 'warehouse'].includes(p);
  if (path.includes('/remeasurements') || path === '/api/remeasurements')
    return p === 'warehouse' || p === 'accounting';
  if (/^\/api\/(flights|consols|rollovers|alerts|monitor)(\/|$)/.test(path))
    return read || p === 'dispatch';
  if (path === '/api/notices' || path.startsWith('/api/notices/'))
    return read || p === 'dispatch';
  if (path === '/api/scan' || /^\/api\/(tracking|warehouse)(\/|$)/.test(path))
    return read || ['warehouse', 'dispatch'].includes(p);
  if (/^\/api\/claims(\/|$)/.test(path))
    return p === 'accounting' || p === 'reception';
  if (
    /^\/api\/(files|orders\/\[id\]\/files|orders\/\[id\]\/waybill|orders\/\[id\]\/route-history)(\/|$)/.test(
      path,
    )
  )
    return read || p === 'reception';
  return false;
}
export function staffViewAllowed(m: Member, view: string) {
  if (m.role !== 'admin' || supervisor(m)) return true;
  const p = m.staffProfile || 'reception';
  const shared = [
    'dashboard',
    'orders',
    'tracking',
    'flights',
    'flight-capacity',
    'hardware',
    'external-notices',
    'queue',
    'staff',
  ];
  const views: Record<string, string[]> = {
    reception: ['customers', 'packing', 'bulk', 'claims', 'credit', 'customs'],
    warehouse: [
      'scan',
      'delivery',
      'packing',
      'remeasurements',
      'warehouse',
      'customs',
    ],
    dispatch: [
      'robots',
      'scan',
      'delivery',
      'consols',
      'integrations',
      'monitor',
      'alerts',
      'notices',
      'team',
      'capacity',
    ],
    accounting: [
      'billing',
      'finance',
      'costs',
      'remeasurements',
      'claims',
      'credit',
      'ledger',
      'customs',
    ],
  };
  return shared.includes(view) || (views[p] || []).includes(view);
}
// Financial records and audit payloads must not leak through broad operational snapshots.
export function redactStaff(value: unknown, member?: Member): unknown {
  if (
    !member ||
    financialAccess(member) ||
    value === null ||
    typeof value !== 'object'
  )
    return value;
  if (Array.isArray(value)) return value.map((v) => redactStaff(v, member));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === 'members') out[key] = [];
    else if (key === 'rates' && member.staffProfile === 'warehouse')
      out[key] = [];
    else if (
      ['merchant', 'contract'].includes(key) &&
      member.staffProfile !== 'warehouse'
    )
      out[key] = v;
    else if (
      [
        'fee',
        'merchantAmount',
        'driverAmount',
        'merchantRate',
        'driverRate',
        'unitPrice',
        'amount',
        'paid',
        'subtotal',
      ].includes(key) &&
      typeof v === 'number'
    )
      out[key] = null;
    else if (
      [
        'contract',
        'priceSnapshot',
        'merchant',
        'driver',
        'merchantPricing',
        'driverPricing',
        'payload',
        'requestPayload',
        'detail',
      ].includes(key)
    )
      continue;
    else out[key] = redactStaff(v, member);
  }
  return out;
}
