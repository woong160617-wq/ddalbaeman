import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export * from './billing-schema';
export * from './registration-schema';
export * from './flight-schema';
export * from './tracking-schema';
export * from './notice-schema';
export * from './packing-schema';
export * from './waybill-schema';
export * from './contract-schema';
export * from './remeasurement-schema';
export * from './cost-schema';
export * from './consol-schema';
export * from './parcel-schema';
export * from './monitor-schema';
export * from './bulk-schema';
export * from './claim-schema';
export * from './ops-schema';
export * from './staff-schema';
export * from './warehouse-schema';
export * from './credit-schema';
export * from './ledger-schema';
export * from './customs-schema';
export * from './mapping-schema';
export * from './capacity-schema';
export * from './hardware-schema';
export * from './integration-schema';
export const members = sqliteTable(
  'members',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull(),
    role: text().notNull(),
    partnerId: text(),
    active: integer().notNull().default(1),
  },
  (t) => [
    check('member_role', sql`${t.role} in ('admin','merchant','driver')`),
  ],
);
export const hubs = sqliteTable('hubs', {
  kind: text().notNull().default('warehouse'),
  id: text().primaryKey(),
  name: text().notNull(),
  company: text().notNull(),
  address: text().notNull(),
  phone: text().notNull(),
  cutoff: text().notNull(),
  timezone: text().notNull().default('Asia/Seoul'),
  active: integer().notNull().default(1),
  // Coarse position (0.01 degree, about 1 km) for distance hints. Optional.
  lat: real(),
  lon: real(),
});
export const partners = sqliteTable(
  'partners',
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    name: text().notNull(),
    phone: text().notNull(),
    address: text().notNull(),
    hubId: text().references(() => hubs.id),
    vehicle: text().notNull().default(''),
    capacity: integer().notNull().default(100),
    dailyLimit: integer().notNull().default(0),
    // How the courier moves: '', walk, transit, bike, motorbike or car (domain/dispatch).
    mode: text().notNull().default(''),
    // Merchants: neighbourhood name and coarse pickup position couriers may see
    // before accepting. Never the street address.
    area: text().notNull().default(''),
    lat: real(),
    lon: real(),
    available: integer().notNull().default(1),
    active: integer().notNull().default(1),
  },
  (t) => [check('partner_kind', sql`${t.kind} in ('merchant','driver')`)],
);
export const customers = sqliteTable(
  'customers',
  {
    id: text().primaryKey(),
    merchantId: text()
      .notNull()
      .references(() => partners.id),
    name: text().notNull(),
    phone: text().notNull(),
    address: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_customers_merchant_contact').on(
      t.merchantId,
      t.name,
      t.phone,
    ),
    index('idx_customers_merchant_updated').on(t.merchantId, t.updatedAt),
    index('idx_customers_updated_id').on(t.updatedAt, t.id),
  ],
);
export const orders = sqliteTable(
  'orders',
  {
    id: text().primaryKey(),
    reference: text().notNull(),
    merchantId: text()
      .notNull()
      .references(() => partners.id),
    merchantName: text().notNull(),
    customerName: text().notNull(),
    customerPhone: text().notNull(),
    customerAddress: text().notNull(),
    pickupAddress: text().notNull(),
    pickupPhone: text().notNull(),
    hubId: text()
      .notNull()
      .references(() => hubs.id),
    driverId: text().references(() => partners.id),
    assignedAt: text(),
    status: text().notNull().default('pending'),
    resumeStatus: text(),
    boxes: integer().notNull(),
    weight: real().notNull(),
    items: text().notNull(),
    notes: text().notNull().default(''),
    deadline: text().notNull(),
    pickupAt: text().notNull(),
    fee: integer().notNull().default(0),
    currency: text().notNull().default('KRW'),
    qrToken: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
    pickedCount: integer().notNull().default(0),
    receivedCount: integer().notNull().default(0),
    issue: text().notNull().default(''),
    lastMutation: text().notNull(),
    // Copied from the merchant when the order uses its registered pickup address.
    pickupArea: text().notNull().default(''),
    pickupLat: real(),
    pickupLon: real(),
  },
  (t) => [
    index('idx_orders_driver_day').on(t.driverId, t.assignedAt),
    uniqueIndex('idx_orders_reference').on(t.reference),
    uniqueIndex('idx_orders_qr').on(t.qrToken),
    index('idx_orders_merchant').on(t.merchantId),
    index('idx_orders_merchant_created').on(t.merchantId, t.createdAt),
    index('idx_orders_created_id').on(t.createdAt, t.id),
    index('idx_orders_offer_hub_deadline').on(t.status, t.hubId, t.deadline),
    index('idx_orders_driver_status').on(t.driverId, t.status),
    index('idx_orders_status_deadline').on(t.status, t.deadline),
    check(
      'order_status',
      sql`${t.status} in ('pending','assigned','picked_up','arrived','received','issue','cancelled')`,
    ),
    check('order_boxes', sql`${t.boxes} between 1 and 300`),
  ],
);
export const events = sqliteTable(
  'events',
  {
    id: text().primaryKey(),
    orderId: text()
      .notNull()
      .references(() => orders.id),
    actorName: text().notNull(),
    action: text().notNull(),
    detail: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_events_order').on(t.orderId)],
);
export const scans = sqliteTable(
  'scans',
  {
    id: text().primaryKey(),
    orderId: text()
      .notNull()
      .references(() => orders.id),
    stage: text().notNull(),
    parcel: integer().notNull(),
    actorId: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_scans_order_stage_parcel').on(
      t.orderId,
      t.stage,
      t.parcel,
    ),
    check('scan_stage', sql`${t.stage} in ('pickup','receive')`),
  ],
);
export const attachments = sqliteTable(
  'attachments',
  {
    id: text().primaryKey(),
    orderId: text()
      .notNull()
      .references(() => orders.id),
    name: text().notNull(),
    size: integer().notNull(),
    contentType: text().notNull(),
    storageKey: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_attachments_order').on(t.orderId)],
);
export const invites = sqliteTable(
  'invites',
  {
    id: text().primaryKey(),
    tokenHash: text().notNull(),
    role: text().notNull(),
    partnerId: text()
      .notNull()
      .references(() => partners.id),
    expiresAt: text().notNull(),
    usedBy: text(),
  },
  (t) => [uniqueIndex('idx_invites_hash').on(t.tokenHash)],
);

// Space applicants do not receive operational membership or access to order details.
export const sharedSpaces = sqliteTable(
  'shared_spaces',
  {
    id: text().primaryKey(),
    ownerId: text().notNull(),
    name: text().notNull(),
    area: text().notNull(),
    address: text().notNull(),
    phone: text().notNull(),
    kind: text().notNull(),
    timezone: text().notNull(),
    opens: text().notNull(),
    closes: text().notNull(),
    capacity: integer().notNull(),
    status: text().notNull(),
    accepting: integer().notNull().default(0),
    reviewNote: text().notNull().default(''),
    reviewedBy: text(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
    revision: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_shared_owner').on(t.ownerId),
    index('idx_space_status').on(t.status, t.createdAt),
  ],
);
export const spaceReservations = sqliteTable(
  'space_reservations',
  {
    orderId: text()
      .primaryKey()
      .references(() => orders.id),
    spaceId: text()
      .notNull()
      .references(() => sharedSpaces.id),
    boxes: integer().notNull(),
    releasedAt: text(),
    releasedBy: text(),
  },
  (t) => [index('idx_reserved_space').on(t.spaceId, t.releasedAt)],
);

// Simulation owns its state and event log. No external device tokens or customer data.
export const robotRuns = sqliteTable(
  'robot_runs',
  {
    id: text().primaryKey(),
    orderId: text(),
    orderRevision: text(),
    reference: text().notNull(),
    activeOrder: text(),
    activeRobot: text(),
    robot: text().notNull(),
    boxes: integer().notNull(),
    weight: real().notNull(),
    loaded: integer().notNull(),
    phase: text().notNull(),
    scenario: text().notNull(),
    reason: text().notNull(),
    started: integer().notNull(),
    progress: integer().notNull(),
    failures: integer().notNull(),
    pin: text().notNull(),
    revision: text().notNull(),
    created: integer().notNull(),
    updated: integer().notNull(),
  },
  (t) => [
    uniqueIndex('idx_robot_order').on(t.activeOrder),
    uniqueIndex('idx_robot_busy').on(t.activeRobot),
    index('idx_robot_recent').on(t.updated),
  ],
);
export const robotEvents = sqliteTable(
  'robot_events',
  {
    id: text().primaryKey(),
    runId: text()
      .notNull()
      .references(() => robotRuns.id),
    operator: text().notNull(),
    action: text().notNull(),
    phase: text().notNull(),
    robot: text().notNull(),
    reason: text().notNull(),
    loaded: integer().notNull(),
    at: integer().notNull(),
  },
  (t) => [index('idx_robot_history').on(t.runId, t.at)],
);

// Only the last fix for an explicitly opted-in trip. Never append a route history.
export const tripLocations = sqliteTable(
  'trip_locations',
  {
    orderId: text()
      .primaryKey()
      .references(() => orders.id),
    actorId: text().notNull(),
    driverId: text().notNull(),
    session: text().notNull(),
    expires: integer().notNull(),
    measured: integer().notNull(),
    lat: real(),
    lon: real(),
    accuracy: integer(),
  },
  (t) => [index('idx_trip_expiry').on(t.expires)],
);
