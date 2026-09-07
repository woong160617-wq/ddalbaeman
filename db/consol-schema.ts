import {
  sqliteTable,
  sqliteView,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const consols = sqliteTable(
  'consols',
  {
    id: text().primaryKey(),
    number: text().notNull(),
    flightId: text().notNull(),
    provider: text().notNull(),
    note: text().notNull(),
    status: text().notNull(),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_consol_number').on(t.number),
    index('idx_consol_flight_status').on(t.flightId, t.status),
    check(
      'consol_status',
      sql`${t.status} in ('draft','sealed','loaded','void')`,
    ),
  ],
);
export const consolItems = sqliteTable(
  'consol_items',
  {
    id: text().primaryKey(),
    consolId: text()
      .notNull()
      .references(() => consols.id),
    orderId: text().notNull(),
    activeKey: text(),
    reference: text().notNull(),
    merchantName: text().notNull(),
    boxes: integer().notNull(),
    weight: real().notNull(),
    packingRevision: text().notNull().default(''),
    createdAt: text().notNull(),
    removedAt: text(),
    removeReason: text().notNull().default(''),
  },
  (t) => [
    uniqueIndex('idx_consol_active_order').on(t.activeKey),
    index('idx_consol_items_group').on(t.consolId, t.activeKey),
    index('idx_consol_items_order').on(t.orderId),
  ],
);
export const consolEvents = sqliteTable(
  'consol_events',
  {
    id: text().primaryKey(),
    consolId: text()
      .notNull()
      .references(() => consols.id),
    action: text().notNull(),
    reason: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    payload: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_consol_events_group').on(t.consolId, t.createdAt)],
);
export const orderRoutes = sqliteTable(
  'order_routes',
  {
    orderId: text().primaryKey(),
    flightId: text().notNull(),
    billingDeadline: text().notNull(),
    revision: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [index('idx_order_routes_flight').on(t.flightId, t.orderId)],
);
export const routeChanges = sqliteTable(
  'route_changes',
  {
    id: text().primaryKey(),
    sourceFlightId: text().notNull(),
    targetFlightId: text().notNull(),
    sourceCode: text().notNull(),
    targetCode: text().notNull(),
    reason: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    payload: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    index('idx_route_changes_source').on(t.sourceFlightId, t.createdAt),
    index('idx_route_changes_target').on(t.targetFlightId, t.createdAt),
  ],
);
export const routeChangeItems = sqliteTable(
  'route_change_items',
  {
    id: text().primaryKey(),
    changeId: text()
      .notNull()
      .references(() => routeChanges.id),
    orderId: text().notNull(),
    reference: text().notNull(),
    oldDeadline: text().notNull(),
    newDeadline: text().notNull(),
    sourceConsol: text().notNull(),
    sourceMaster: text().notNull(),
    targetMaster: text().notNull(),
  },
  (t) => [
    index('idx_route_items_change').on(t.changeId),
    index('idx_route_items_order').on(t.orderId),
  ],
);
// Operational route is separate from immutable intake pricing. UNION branches preserve flight indexes.
export const shipmentFlights = sqliteView('shipment_flights', {
  orderId: text().notNull(),
  flightId: text().notNull(),
}).as(
  sql`SELECT b.orderId,b.flightId FROM order_flights b WHERE NOT EXISTS(SELECT 1 FROM order_routes r WHERE r.orderId=b.orderId) UNION ALL SELECT r.orderId,r.flightId FROM order_routes r`,
);
