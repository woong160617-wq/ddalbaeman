import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
export const creditAccounts = sqliteTable(
  'credit_accounts',
  {
    id: text().primaryKey(),
    merchantId: text().notNull(),
    currency: text().notNull(),
    limitMinor: integer().notNull(),
    enabled: integer().notNull(),
    blockOverdue: integer().notNull(),
    dueDays: integer().notNull(),
    timezone: text().notNull(),
    revision: text().notNull(),
    updatedAt: text().notNull(),
    updatedBy: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_credit_merchant_currency').on(t.merchantId, t.currency),
  ],
);
export const creditRequests = sqliteTable(
  'credit_requests',
  {
    id: text().primaryKey(),
    merchantId: text().notNull(),
    currency: text().notNull(),
    amount: integer().notNull(),
    payload: text().notNull(),
    payloadHash: text().notNull(),
    summary: text().notNull(),
    reason: text().notNull(),
    requesterId: text().notNull(),
    requesterName: text().notNull(),
    status: text().notNull().default('pending'),
    createdAt: text().notNull(),
    reviewerId: text().notNull().default(''),
    reviewerName: text().notNull().default(''),
    reviewNote: text().notNull().default(''),
    reviewedAt: text().notNull().default(''),
    expiresAt: text().notNull().default(''),
    usedAt: text().notNull().default(''),
  },
  (t) => [
    index('idx_credit_request_merchant').on(
      t.merchantId,
      t.status,
      t.createdAt,
    ),
  ],
);
export const creditEvents = sqliteTable(
  'credit_events',
  {
    id: text().primaryKey(),
    merchantId: text().notNull(),
    currency: text().notNull(),
    action: text().notNull(),
    detail: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_credit_event_merchant').on(t.merchantId, t.createdAt)],
);
