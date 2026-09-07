import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const measurementReviews = sqliteTable(
  'measurement_reviews',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    merchantId: text().notNull(),
    currency: text().notNull(),
    beforeSnapshot: text().notNull(),
    afterSnapshot: text().notNull(),
    evidenceIds: text().notNull(),
    reason: text().notNull(),
    delta: integer().notNull(),
    status: text().notNull(),
    pendingKey: text(),
    baseId: text().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
    reviewedBy: text(),
    reviewedName: text(),
    reviewedAt: text(),
    reviewReason: text().notNull().default(''),
  },
  (t) => [
    uniqueIndex('idx_measurement_pending').on(t.pendingKey),
    index('idx_measurement_order_status').on(t.orderId, t.status, t.reviewedAt),
    index('idx_measurement_merchant_status').on(
      t.merchantId,
      t.status,
      t.createdAt,
    ),
    check(
      'measurement_status',
      sql`${t.status} in ('pending','approved','rejected')`,
    ),
    check(
      'measurement_pending',
      sql`(${t.status}='pending' and ${t.pendingKey}=${t.orderId}) or (${t.status}<>'pending' and ${t.pendingKey} is null)`,
    ),
    check(
      'measurement_currency',
      sql`${t.currency} in ('KRW','CNY','USD','VND')`,
    ),
  ],
);
export const measurementFiles = sqliteTable(
  'measurement_files',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    name: text().notNull(),
    size: integer().notNull(),
    contentType: text().notNull(),
    storageKey: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_measurement_files_order').on(t.orderId)],
);
export const weightAdjustments = sqliteTable(
  'weight_adjustments',
  {
    id: text()
      .primaryKey()
      .references(() => measurementReviews.id),
    orderId: text().notNull(),
    merchantId: text().notNull(),
    currency: text().notNull(),
    invoiceId: text().notNull(),
    reference: text().notNull(),
    period: text().notNull(),
    amount: integer().notNull(),
    settled: integer().notNull().default(0),
    createdAt: text().notNull(),
    lastMutation: text().notNull(),
  },
  (t) => [
    index('idx_adjustment_order').on(t.orderId),
    index('idx_adjustment_merchant_period').on(t.merchantId, t.period),
    index('idx_adjustment_invoice').on(t.invoiceId),
    check(
      'adjustment_amount',
      sql`${t.amount}<>0 and abs(${t.amount})<=1000000000000 and ${t.settled}>=0 and ${t.settled}<=abs(${t.amount})`,
    ),
    check(
      'adjustment_currency',
      sql`${t.currency} in ('KRW','CNY','USD','VND')`,
    ),
  ],
);
export const adjustmentPayments = sqliteTable(
  'adjustment_payments',
  {
    id: text().primaryKey(),
    adjustmentId: text()
      .notNull()
      .references(() => weightAdjustments.id),
    amount: integer().notNull(),
    reference: text().notNull(),
    memo: text().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    index('idx_adjustment_payment_parent').on(t.adjustmentId),
    check(
      'adjustment_payment_amount',
      sql`${t.amount}>0 and ${t.amount}<=1000000000000`,
    ),
  ],
);
