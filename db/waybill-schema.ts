import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const waybills = sqliteTable('waybills', {
  orderId: text().primaryKey(),
  revision: text().notNull(),
});
export const waybillRevisions = sqliteTable(
  'waybill_revisions',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    documentJson: text().notNull(),
    requestHash: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
    reason: text().notNull(),
    attemptId: text().notNull(),
  },
  (t) => [index('idx_waybill_order_time').on(t.orderId, t.createdAt)],
);
export const trackingLimits = sqliteTable(
  'tracking_limits',
  {
    key: text().primaryKey(),
    attempts: integer().notNull(),
    expiresAt: integer().notNull(),
  },
  (t) => [index('idx_tracking_limits_expiry').on(t.expiresAt)],
);
