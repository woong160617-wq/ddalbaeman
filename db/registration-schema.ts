import { sqliteTable, text, index, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const registrations = sqliteTable(
  'registrations',
  {
    userId: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull(),
    role: text().notNull(),
    company: text().notNull(),
    phone: text().notNull(),
    address: text().notNull(),
    country: text().notNull(),
    businessNumber: text().notNull(),
    vehicle: text().notNull(),
    note: text().notNull(),
    status: text().notNull().default('pending'),
    partnerId: text(),
    reviewNote: text().notNull().default(''),
    reviewedBy: text(),
    reviewedAt: text(),
    createdAt: text().notNull(),
    updatedAt: text().notNull(),
    revision: text().notNull(),
  },
  (t) => [
    index('idx_registrations_status_created').on(t.status, t.createdAt),
    check('registration_role', sql`${t.role} in ('admin','merchant','driver')`),
    check(
      'registration_status',
      sql`${t.status} in ('pending','approved','rejected')`,
    ),
  ],
);
export const registrationEvents = sqliteTable(
  'registration_events',
  {
    id: text().primaryKey(),
    userId: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    action: text().notNull(),
    detail: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_registration_events_user').on(t.userId, t.createdAt)],
);
