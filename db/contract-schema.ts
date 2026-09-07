import {
  sqliteTable,
  text,
  integer,
  index,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { flights } from './flight-schema';
export const flightContracts = sqliteTable(
  'flight_contracts',
  {
    id: text().primaryKey(),
    flightId: text()
      .notNull()
      .references(() => flights.id),
    merchantId: text().notNull(),
    currency: text().notNull(),
    name: text().notNull(),
    validFrom: text().notNull(),
    validUntil: text().notNull(),
    unit: text().notNull(),
    tiers: text().notNull(),
    active: integer().notNull().default(1),
    revision: text().notNull(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    index('idx_contract_match').on(
      t.flightId,
      t.merchantId,
      t.currency,
      t.active,
      t.validFrom,
      t.validUntil,
    ),
    check('contract_window', sql`${t.validFrom}<${t.validUntil}`),
    check('contract_active', sql`${t.active} in (0,1)`),
    check('contract_currency', sql`${t.currency} in ('KRW','CNY','USD','VND')`),
    check('contract_unit', sql`${t.unit} in ('kg','box','order')`),
  ],
);
