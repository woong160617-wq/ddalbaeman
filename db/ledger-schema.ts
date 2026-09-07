import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const ledgerVouchers = sqliteTable(
  'ledger_vouchers',
  {
    id: text().primaryKey(),
    number: text().notNull(),
    partnerId: text().notNull(),
    partnerName: text().notNull(),
    partnerKind: text().notNull(),
    invoiceId: text().notNull(),
    currency: text().notNull(),
    kind: text().notNull(),
    direction: text().notNull(),
    amount: integer().notNull(),
    settled: integer().notNull().default(0),
    period: text().notNull(),
    dueDate: text().notNull(),
    reason: text().notNull(),
    reference: text().notNull(),
    payload: text().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
    revision: text().notNull(),
  },
  (t) => [
    index('idx_ledger_partner_currency').on(t.partnerId, t.currency),
    index('idx_ledger_period').on(t.period),
    index('idx_ledger_invoice').on(t.invoiceId),
    check(
      'ledger_amount',
      sql`${t.amount}>0 AND ${t.amount}<=1000000000000 AND ${t.settled}>=0 AND ${t.settled}<=${t.amount}`,
    ),
    check('ledger_direction', sql`${t.direction} IN ('receivable','payable')`),
    check('ledger_kind', sql`${t.kind} IN ('adjustment','refund')`),
  ],
);
export const ledgerSettlements = sqliteTable(
  'ledger_settlements',
  {
    id: text().primaryKey(),
    voucherId: text()
      .notNull()
      .references(() => ledgerVouchers.id),
    targetType: text().notNull(),
    targetId: text().notNull(),
    kind: text().notNull(),
    amount: integer().notNull(),
    period: text().notNull(),
    businessDate: text().notNull(),
    reference: text().notNull(),
    reason: text().notNull(),
    payload: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    index('idx_ledger_settlements_voucher').on(t.voucherId),
    index('idx_ledger_settlements_period').on(t.period),
    check(
      'ledger_settlement_amount',
      sql`${t.amount}>0 AND ${t.amount}<=1000000000000`,
    ),
    check('ledger_settlement_kind', sql`${t.kind} IN ('cash','offset')`),
  ],
);
export const ledgerFx = sqliteTable(
  'ledger_fx',
  {
    id: text().primaryKey(),
    period: text().notNull(),
    fromCurrency: text().notNull(),
    toCurrency: text().notNull(),
    rate: text().notNull(),
    rateDate: text().notNull(),
    source: text().notNull(),
    reason: text().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_ledger_fx_period_pair').on(
      t.period,
      t.fromCurrency,
      t.toCurrency,
    ),
  ],
);
export const ledgerCloses = sqliteTable('ledger_closes', {
  period: text().primaryKey(),
  id: text().notNull(),
  reportCurrency: text().notNull(),
  snapshot: text().notNull(),
  reason: text().notNull(),
  actorId: text().notNull(),
  actorName: text().notNull(),
  createdAt: text().notNull(),
});
