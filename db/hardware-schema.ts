import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const hardwareProfiles = sqliteTable(
  'hardware_profiles',
  {
    id: text().primaryKey(),
    ownerId: text().notNull(),
    kind: text().notNull(),
    name: text().notNull(),
    manufacturer: text().notNull(),
    model: text().notNull(),
    adapter: text().notNull(),
    config: text().notNull(),
    revision: text().notNull(),
    active: integer().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [index('idx_hardware_owner').on(t.ownerId, t.kind, t.updatedAt)],
);
export const hardwareEvents = sqliteTable(
  'hardware_events',
  {
    id: text().primaryKey(),
    ownerId: text().notNull(),
    profileId: text().notNull(),
    kind: text().notNull(),
    record: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_hardware_events_owner').on(t.ownerId, t.createdAt)],
);
export const hardwarePrints = sqliteTable(
  'hardware_prints',
  {
    id: text().primaryKey(),
    ownerId: text().notNull(),
    orderId: text().notNull(),
    profileId: text().notNull(),
    profileRevision: text().notNull(),
    profileSnapshot: text().notNull(),
    waybillRevision: text().notNull(),
    lastMutation: text().notNull(),
    reference: text().notNull(),
    copies: integer().notNull(),
    status: text().notNull(),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
    note: text().notNull(),
    actorId: text().notNull(),
  },
  (t) => [index('idx_hardware_print_owner').on(t.ownerId, t.createdAt)],
);
