import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
export const bulkBatches = sqliteTable(
  'bulk_batches',
  {
    id: text().primaryKey(),
    merchantId: text().notNull(),
    actorId: text().notNull(),
    filename: text().notNull(),
    fileHash: text().notNull(),
    mappingSnapshot: text().notNull().default(''),
    flightId: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_bulk_merchant_created').on(t.merchantId, t.createdAt)],
);
export const bulkRows = sqliteTable(
  'bulk_rows',
  {
    id: text().primaryKey(),
    batchId: text()
      .notNull()
      .references(() => bulkBatches.id),
    rowNumber: integer().notNull(),
    externalRef: text().notNull(),
    orderId: text().notNull(),
    sourceHash: text().notNull(),
    payload: text().notNull(),
    currency: text().notNull(),
    amount: integer().notNull(),
    status: text().notNull(),
    error: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [uniqueIndex('idx_bulk_row_number').on(t.batchId, t.rowNumber)],
);
export const bulkKeys = sqliteTable(
  'bulk_keys',
  {
    id: text().primaryKey(),
    merchantId: text().notNull(),
    externalRef: text().notNull(),
    sourceHash: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [uniqueIndex('idx_bulk_merchant_ref').on(t.merchantId, t.externalRef)],
);
