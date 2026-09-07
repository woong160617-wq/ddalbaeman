import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
export const customsDrafts = sqliteTable('customs_drafts', {
  orderId: text().primaryKey(),
  packingId: text().notNull(),
  revision: text().notNull(),
  payload: text().notNull(),
  updatedBy: text().notNull(),
  updatedName: text().notNull(),
  updatedAt: text().notNull(),
});
export const customsDocuments = sqliteTable(
  'customs_documents',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    merchantId: text().notNull(),
    invoiceNo: text().notNull(),
    packingId: text().notNull(),
    draftRevision: text().notNull(),
    sourceHash: text().notNull(),
    snapshot: text().notNull(),
    currency: text().notNull(),
    total: integer().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    index('idx_customs_order_created').on(t.orderId, t.createdAt),
    index('idx_customs_merchant_created').on(t.merchantId, t.createdAt),
    uniqueIndex('idx_customs_source').on(t.orderId, t.sourceHash),
  ],
);
