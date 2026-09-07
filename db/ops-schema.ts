import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  index,
} from 'drizzle-orm/sqlite-core';
export const opsMetrics = sqliteTable(
  'ops_metrics',
  {
    hour: text().notNull(),
    route: text().notNull(),
    status: integer().notNull(),
    bucket: integer().notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.hour, t.route, t.status, t.bucket] })],
);
export const opsChecks = sqliteTable(
  'ops_checks',
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    outcome: text().notNull(),
    detail: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
    requestHash: text().notNull(),
  },
  (t) => [index('idx_ops_checks_created').on(t.createdAt)],
);
