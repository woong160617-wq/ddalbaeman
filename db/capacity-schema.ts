import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const flightCapacity = sqliteTable('flight_capacity', {
  flightId: text().primaryKey(),
  grams: integer().notNull(),
  volumeMm3: integer().notNull(),
  boxes: integer().notNull(),
  warningPercent: integer().notNull(),
  revision: text().notNull(),
  updatedAt: text().notNull(),
});
export const capacityEvents = sqliteTable(
  'capacity_events',
  {
    id: text().primaryKey(),
    flightId: text().notNull(),
    settings: text().notNull(),
    reason: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_capacity_event_flight').on(t.flightId, t.createdAt)],
);
