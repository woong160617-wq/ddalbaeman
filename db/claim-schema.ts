import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
export const shipmentClaims = sqliteTable(
  'shipment_claims',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    merchantId: text().notNull(),
    reference: text().notNull(),
    kind: text().notNull(),
    parcels: text().notNull(),
    description: text().notNull(),
    status: text().notNull(),
    activeKey: text(),
    assignedTo: text(),
    dueAt: text().notNull(),
    resolution: text().notNull().default(''),
    amount: integer().notNull().default(0),
    currency: text().notNull(),
    replacementOrderId: text().notNull().default(''),
    transactionRef: text().notNull().default(''),
    createdBy: text().notNull(),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_claim_active_order_kind').on(t.activeKey),
    index('idx_claim_merchant_created').on(t.merchantId, t.createdAt),
    index('idx_claim_status_due').on(t.status, t.dueAt),
  ],
);
export const claimEvents = sqliteTable(
  'claim_events',
  {
    id: text().primaryKey(),
    claimId: text()
      .notNull()
      .references(() => shipmentClaims.id),
    action: text().notNull(),
    note: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    payload: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_claim_events_claim').on(t.claimId, t.createdAt)],
);
export const claimFiles = sqliteTable(
  'claim_files',
  {
    id: text().primaryKey(),
    claimId: text()
      .notNull()
      .references(() => shipmentClaims.id),
    filename: text().notNull(),
    storageKey: text().notNull(),
    size: integer().notNull(),
    mime: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_claim_files_claim').on(t.claimId)],
);
