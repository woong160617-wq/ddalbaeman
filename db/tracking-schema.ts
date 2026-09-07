import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const flightMasters = sqliteTable(
  'flight_masters',
  {
    flightId: text().primaryKey(),
    masterNumber: text().notNull(),
    trackingUrl: text().notNull(),
    stage: text().notNull(),
    occurredAt: text().notNull(),
    location: text().notNull(),
    note: text().notNull(),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    index('idx_flight_masters_number').on(t.masterNumber),
    check(
      'master_stage',
      sql`${t.stage} in ('registered','departed','arrived','customs_released')`,
    ),
  ],
);
export const masterEvents = sqliteTable(
  'master_events',
  {
    id: text().primaryKey(),
    flightId: text().notNull(),
    masterNumber: text().notNull(),
    stage: text().notNull(),
    occurredAt: text().notNull(),
    location: text().notNull(),
    note: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_master_events_flight_time').on(t.flightId, t.occurredAt)],
);
export const deliveries = sqliteTable(
  'deliveries',
  {
    orderId: text().primaryKey(),
    driverId: text().notNull(),
    driverName: text().notNull(),
    status: text().notNull(),
    scannedCount: integer().notNull().default(0),
    recipientName: text().notNull().default(''),
    signatureKey: text().notNull().default(''),
    signatureType: text().notNull().default(''),
    signatureHash: text().notNull().default(''),
    deliveredAt: text(),
    completedBy: text(),
    requestId: text(),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    index('idx_deliveries_driver_status').on(t.driverId, t.status),
    check(
      'delivery_status',
      sql`${t.status} in ('assigned','in_transit','delivered')`,
    ),
  ],
);
export const deliveryScans = sqliteTable(
  'delivery_scans',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    parcel: integer().notNull(),
    actorId: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_delivery_scans_order_parcel').on(t.orderId, t.parcel),
  ],
);
