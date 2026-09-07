import { sqliteTable, text, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const staffAccess = sqliteTable('staff_access', {
  memberId: text().primaryKey(),
  profile: text().notNull(),
  revision: text().notNull(),
  updatedAt: text().notNull(),
  updatedBy: text().notNull(),
});
export const staffEvents = sqliteTable(
  'staff_events',
  {
    id: text().primaryKey(),
    memberId: text().notNull(),
    profile: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    reason: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_staff_events_member').on(t.memberId, t.createdAt)],
);
export const approvals = sqliteTable(
  'staff_approvals',
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    targetId: text().notNull(),
    summary: text().notNull(),
    payload: text().notNull(),
    payloadHash: text().notNull(),
    activeKey: text(),
    requesterId: text().notNull(),
    requesterName: text().notNull(),
    status: text().notNull().default('pending'),
    reviewerId: text().notNull().default(''),
    reviewerName: text().notNull().default(''),
    reviewNote: text().notNull().default(''),
    createdAt: text().notNull(),
    reviewedAt: text().notNull().default(''),
  },
  (t) => [
    uniqueIndex('idx_approval_active').on(t.activeKey),
    index('idx_approval_status').on(t.status, t.createdAt),
  ],
);
// NOT NULL + unique guard makes approval consumption and its business batch atomic.
export const approvalEffects = sqliteTable('approval_effects', {
  id: text().notNull().primaryKey(),
});
