import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const mappingProfiles = sqliteTable(
  'mapping_profiles',
  {
    id: text().primaryKey(),
    ownerId: text().notNull(),
    kind: text().notNull(),
    name: text().notNull(),
    spec: text().notNull(),
    revision: text().notNull(),
    active: integer().notNull(),
    updatedAt: text().notNull(),
    actorName: text().notNull(),
  },
  (t) => [index('idx_mapping_owner_kind').on(t.ownerId, t.kind, t.updatedAt)],
);
export const mappingRevisions = sqliteTable(
  'mapping_revisions',
  {
    id: text().primaryKey(),
    profileId: text().notNull(),
    snapshot: text().notNull(),
    reason: text().notNull(),
    actorId: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_mapping_revision_profile').on(t.profileId, t.createdAt)],
);
