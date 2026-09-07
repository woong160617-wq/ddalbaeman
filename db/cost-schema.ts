import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  primaryKey,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const costSuppliers = sqliteTable(
  'cost_suppliers',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    kind: text().notNull(),
    contact: text().notNull(),
    note: text().notNull(),
    active: integer().notNull().default(1),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    index('idx_cost_suppliers_active_name').on(t.active, t.name),
    check('cost_supplier_active', sql`${t.active} in (0,1)`),
  ],
);
export const costEntries = sqliteTable(
  'cost_entries',
  {
    id: text().primaryKey(),
    supplierId: text()
      .notNull()
      .references(() => costSuppliers.id),
    supplierName: text().notNull(),
    flightId: text().notNull(),
    flightCode: text().notNull(),
    category: text().notNull(),
    currency: text().notNull(),
    amount: integer().notNull(),
    paid: integer().notNull().default(0),
    documentNo: text().notNull(),
    lineNumber: integer().notNull(),
    period: text().notNull(),
    dueDate: text().notNull(),
    note: text().notNull(),
    status: text().notNull(),
    allocationId: text().notNull(),
    revision: text().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
    requestPayload: text().notNull(),
    activeKey: text(),
  },
  (t) => [
    uniqueIndex('idx_cost_active_document').on(t.activeKey),
    index('idx_cost_period_currency').on(t.period, t.currency),
    index('idx_cost_flight').on(t.flightId, t.status),
    index('idx_cost_supplier').on(t.supplierId, t.status),
    check(
      'cost_amount',
      sql`${t.amount}>0 and ${t.amount}<=1000000000000 and ${t.paid}>=0 and ${t.paid}<=${t.amount}`,
    ),
    check('cost_status', sql`${t.status} in ('posted','void')`),
    check('cost_currency', sql`${t.currency} in ('KRW','CNY','USD','VND')`),
  ],
);
export const costRuns = sqliteTable(
  'cost_runs',
  {
    id: text().primaryKey(),
    costId: text()
      .notNull()
      .references(() => costEntries.id),
    method: text().notNull(),
    scope: text().notNull(),
    payload: text().notNull(),
    reason: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_cost_run_parent').on(t.costId, t.createdAt)],
);
export const costAllocations = sqliteTable(
  'cost_allocations',
  {
    runId: text()
      .notNull()
      .references(() => costRuns.id),
    position: integer().notNull(),
    orderId: text(),
    merchantId: text(),
    merchantName: text().notNull(),
    reference: text().notNull(),
    basis: real().notNull(),
    amount: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.runId, t.position] }),
    index('idx_cost_allocation_order').on(t.orderId),
    check(
      'cost_allocation_amount',
      sql`${t.amount}>=0 and ${t.amount}<=1000000000000`,
    ),
  ],
);
export const costPayments = sqliteTable(
  'cost_payments',
  {
    id: text().primaryKey(),
    costId: text()
      .notNull()
      .references(() => costEntries.id),
    amount: integer().notNull(),
    reference: text().notNull(),
    memo: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    index('idx_cost_payment_parent').on(t.costId),
    index('idx_cost_payment_date').on(t.createdAt),
    check(
      'cost_payment_amount',
      sql`${t.amount}>0 and ${t.amount}<=1000000000000`,
    ),
  ],
);
export const costEvents = sqliteTable(
  'cost_events',
  {
    id: text().primaryKey(),
    costId: text()
      .notNull()
      .references(() => costEntries.id),
    actorName: text().notNull(),
    action: text().notNull(),
    detail: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_cost_event_parent').on(t.costId, t.createdAt)],
);
