import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const flightAlerts = sqliteTable(
  'flight_alerts',
  {
    id: text().primaryKey(),
    flightId: text().notNull(),
    type: text().notNull(),
    severity: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    status: text().notNull().default('active'),
    resolution: text().notNull().default(''),
    revision: text().notNull(),
    createdBy: text().notNull(),
    createdAt: text().notNull(),
    resolvedAt: text(),
  },
  (t) => [
    index('idx_flight_alerts_flight_status').on(t.flightId, t.status),
    index('idx_flight_alerts_status_created').on(t.status, t.createdAt),
    check('flight_alert_status', sql`${t.status} in ('active','resolved')`),
    check(
      'flight_alert_severity',
      sql`${t.severity} in ('warning','critical')`,
    ),
  ],
);
export const companyNotices = sqliteTable(
  'company_notices',
  {
    id: text().primaryKey(),
    number: text().notNull(),
    alertId: text().notNull(),
    merchantId: text().notNull(),
    merchantName: text().notNull(),
    kind: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    flightCode: text().notNull(),
    masterNumber: text().notNull(),
    origin: text().notNull(),
    destination: text().notNull(),
    departureAt: text().notNull(),
    timezone: text().notNull(),
    generation: text().notNull(),
    createdAt: text().notNull(),
    readAt: text(),
    readBy: text(),
  },
  (t) => [
    uniqueIndex('idx_company_notices_alert_merchant_kind').on(
      t.alertId,
      t.merchantId,
      t.kind,
    ),
    index('idx_company_notices_merchant_created').on(t.merchantId, t.createdAt),
    index('idx_company_notices_generation').on(t.generation),
    check('notice_kind', sql`${t.kind} in ('issued','resolved')`),
  ],
);
export const noticeOrders = sqliteTable(
  'notice_orders',
  {
    id: text().primaryKey(),
    noticeId: text().notNull(),
    orderId: text().notNull(),
    reference: text().notNull(),
    boxes: integer().notNull(),
  },
  (t) => [
    uniqueIndex('idx_notice_orders_notice_order').on(t.noticeId, t.orderId),
  ],
);
