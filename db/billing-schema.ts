import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const billingPreferences = sqliteTable(
  'billing_preferences',
  {
    partnerId: text().primaryKey(),
    mode: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [check('preference_mode', sql`${t.mode} in ('per_order','monthly')`)],
);
export const invoices = sqliteTable(
  'invoices',
  {
    id: text().primaryKey(),
    number: text().notNull(),
    partnerId: text().notNull(),
    partnerName: text().notNull(),
    direction: text().notNull(),
    currency: text().notNull(),
    mode: text().notNull(),
    period: text().notNull(),
    dueDate: text().notNull(),
    total: integer().notNull(),
    paid: integer().notNull().default(0),
    status: text().notNull().default('issued'),
    memo: text().notNull(),
    createdBy: text().notNull(),
    createdAt: text().notNull(),
    lastMutation: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_invoice_number').on(t.number),
    index('idx_invoice_partner_period').on(t.partnerId, t.period),
    index('idx_invoice_period_currency').on(t.period, t.currency),
    check(
      'invoice_amount',
      sql`${t.total}>0 and ${t.total}<=100000000000000 and ${t.paid}>=0 and ${t.paid}<=${t.total}`,
    ),
    check('invoice_direction', sql`${t.direction} in ('receivable','payable')`),
    check('invoice_currency', sql`${t.currency} in ('KRW','CNY','USD','VND')`),
    check('invoice_mode', sql`${t.mode} in ('per_order','monthly')`),
    check('invoice_status', sql`${t.status} in ('issued','void')`),
  ],
);
export const invoiceLines = sqliteTable(
  'invoice_lines',
  {
    id: text().primaryKey(),
    invoiceId: text()
      .notNull()
      .references(() => invoices.id),
    orderId: text().notNull(),
    reference: text().notNull(),
    amount: integer().notNull(),
    activeKey: text(),
    calculation: text().notNull().default(''),
  },
  (t) => [
    uniqueIndex('idx_invoice_line_active').on(t.activeKey),
    index('idx_invoice_lines_invoice').on(t.invoiceId),
    check('line_amount', sql`${t.amount}>0 and ${t.amount}<=1000000000000`),
  ],
);
export const payments = sqliteTable(
  'payments',
  {
    id: text().primaryKey(),
    invoiceId: text()
      .notNull()
      .references(() => invoices.id),
    amount: integer().notNull(),
    method: text().notNull(),
    reference: text().notNull(),
    memo: text().notNull(),
    status: text().notNull(),
    createdBy: text().notNull(),
    createdAt: text().notNull(),
    confirmedBy: text(),
    confirmedAt: text(),
  },
  (t) => [
    index('idx_payments_invoice').on(t.invoiceId),
    index('idx_payments_confirmed').on(t.confirmedAt),
    check('payment_amount', sql`${t.amount}>0 and ${t.amount}<=1000000000000`),
    check(
      'payment_status',
      sql`${t.status} in ('pending','confirmed','rejected')`,
    ),
  ],
);
export const billingEvents = sqliteTable(
  'billing_events',
  {
    id: text().primaryKey(),
    invoiceId: text()
      .notNull()
      .references(() => invoices.id),
    actorName: text().notNull(),
    action: text().notNull(),
    detail: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_billing_events_invoice').on(t.invoiceId)],
);
