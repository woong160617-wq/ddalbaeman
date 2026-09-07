import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
export const deliveryReceipts = sqliteTable(
  'delivery_receipts',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    recipientName: text().notNull(),
    signatureKey: text().notNull(),
    signatureHash: text().notNull(),
    parcels: text().notNull(),
    actorId: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_receipts_order_time').on(t.orderId, t.createdAt)],
);
export const receiptItems = sqliteTable(
  'receipt_items',
  {
    id: text().primaryKey(),
    receiptId: text()
      .notNull()
      .references(() => deliveryReceipts.id),
    orderId: text().notNull(),
    parcel: integer().notNull(),
  },
  (t) => [
    uniqueIndex('idx_receipt_order_parcel').on(t.orderId, t.parcel),
    index('idx_receipt_items_receipt').on(t.receiptId),
  ],
);
