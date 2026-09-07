import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const monitorState = sqliteTable('monitor_state', {
  id: text().primaryKey(),
  cutoffMinutes: integer().notNull().default(60),
  staleHours: integer().notNull().default(24),
  expiryHours: integer().notNull().default(24),
  lastChecked: text().notNull().default(''),
  revision: text().notNull(),
});
export const monitorFlags = sqliteTable(
  'monitor_flags',
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    entityId: text().notNull(),
    reference: text().notNull(),
    detail: text().notNull(),
    status: text().notNull(),
    firstSeen: text().notNull(),
    lastSeen: text().notNull(),
    resolvedAt: text(),
    note: text().notNull().default(''),
    revision: text().notNull(),
  },
  (t) => [index('idx_monitor_status_seen').on(t.status, t.firstSeen)],
);
export const monitorEvents = sqliteTable(
  'monitor_events',
  {
    id: text().primaryKey(),
    flagId: text().notNull(),
    action: text().notNull(),
    note: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_monitor_events_flag').on(t.flagId, t.createdAt)],
);
