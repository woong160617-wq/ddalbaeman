import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const flights = sqliteTable(
  'flights',
  {
    id: text().primaryKey(),
    code: text().notNull(),
    airline: text().notNull(),
    origin: text().notNull(),
    destination: text().notNull(),
    departureAt: text().notNull(),
    arrivalAt: text().notNull(),
    cutoffAt: text().notNull(),
    timezone: text().notNull(),
    hubId: text().notNull(),
    status: text().notNull(),
    note: text().notNull(),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_flights_code_departure').on(t.code, t.departureAt),
    index('idx_flights_hub_departure').on(t.hubId, t.departureAt),
    check(
      'flight_status',
      sql`${t.status} in ('open','closed','departed','cancelled')`,
    ),
    check(
      'flight_schedule',
      sql`${t.cutoffAt}<${t.departureAt} and ${t.departureAt}<${t.arrivalAt}`,
    ),
  ],
);
export const flightRates = sqliteTable(
  'flight_rates',
  {
    id: text().primaryKey(),
    flightId: text()
      .notNull()
      .references(() => flights.id),
    currency: text().notNull(),
    merchantUnit: text().notNull(),
    merchantRate: integer().notNull(),
    driverUnit: text().notNull(),
    driverRate: integer().notNull(),
    weightRules: text().notNull().default('{}'),
    tariffRules: text().notNull().default('{}'),
    revision: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_flight_rates_currency').on(t.flightId, t.currency),
    check(
      'flight_rate_currency',
      sql`${t.currency} in ('KRW','CNY','USD','VND')`,
    ),
    check(
      'flight_rate_units',
      sql`${t.merchantUnit} in ('kg','box','order') and ${t.driverUnit} in ('kg','box','order')`,
    ),
    check(
      'flight_rate_amounts',
      sql`${t.merchantRate}>0 and ${t.merchantRate}<=1000000000000 and ${t.driverRate}>=0 and ${t.driverRate}<=1000000000000`,
    ),
  ],
);
export const orderFlights = sqliteTable(
  'order_flights',
  {
    orderId: text().primaryKey(),
    flightId: text()
      .notNull()
      .references(() => flights.id),
    rateId: text()
      .notNull()
      .references(() => flightRates.id),
    currency: text().notNull(),
    code: text().notNull(),
    origin: text().notNull(),
    destination: text().notNull(),
    departureAt: text().notNull(),
    timezone: text().notNull(),
    merchantUnit: text().notNull(),
    merchantRate: integer().notNull(),
    merchantQuantity: real().notNull(),
    merchantAmount: integer().notNull(),
    driverUnit: text().notNull(),
    driverRate: integer().notNull(),
    driverQuantity: real().notNull(),
    driverAmount: integer().notNull(),
    weightSnapshot: text().notNull().default('{}'),
    tariffSnapshot: text().notNull().default('{}'),
    contractSnapshot: text().notNull().default('{}'),
    measurements: text().notNull().default('[]'),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_order_flights_flight').on(t.flightId, t.orderId)],
);
export const flightEvents = sqliteTable(
  'flight_events',
  {
    id: text().primaryKey(),
    flightId: text()
      .notNull()
      .references(() => flights.id),
    actorId: text().notNull(),
    actorName: text().notNull(),
    action: text().notNull(),
    detail: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_flight_events_flight').on(t.flightId, t.createdAt)],
);
