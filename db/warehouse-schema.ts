import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
export const warehouseBins = sqliteTable(
  'warehouse_bins',
  {
    id: text().primaryKey(),
    hubId: text().notNull(),
    code: text().notNull(),
    name: text().notNull(),
    qrToken: text().notNull(),
    active: integer().notNull().default(1),
    revision: text().notNull(),
    updatedAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_bin_hub_code').on(t.hubId, t.code),
    uniqueIndex('idx_bin_qr').on(t.qrToken),
  ],
);
export const warehousePositions = sqliteTable(
  'warehouse_positions',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    parcel: integer().notNull(),
    binId: text(),
    placedAt: text().notNull(),
    revision: text().notNull(),
  },
  (t) => [
    uniqueIndex('idx_position_parcel').on(t.orderId, t.parcel),
    index('idx_position_bin').on(t.binId, t.placedAt),
  ],
);
export const warehouseMoves = sqliteTable(
  'warehouse_moves',
  {
    id: text().primaryKey(),
    orderId: text().notNull(),
    parcel: integer().notNull(),
    fromBin: text(),
    toBin: text(),
    action: text().notNull(),
    note: text().notNull(),
    actorId: text().notNull(),
    actorName: text().notNull(),
    payload: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('idx_move_parcel').on(t.orderId, t.parcel, t.createdAt)],
);
export const stocktakes = sqliteTable(
  'warehouse_stocktakes',
  {
    id: text().primaryKey(),
    binId: text().notNull(),
    activeKey: text(),
    status: text().notNull().default('open'),
    note: text().notNull(),
    createdBy: text().notNull(),
    createdName: text().notNull(),
    createdAt: text().notNull(),
    closedBy: text().notNull().default(''),
    closedName: text().notNull().default(''),
    closedAt: text().notNull().default(''),
    closeNote: text().notNull().default(''),
  },
  (t) => [
    uniqueIndex('idx_stocktake_open_bin').on(t.activeKey),
    index('idx_stocktake_created').on(t.createdAt),
  ],
);
export const stocktakeItems = sqliteTable(
  'warehouse_stocktake_items',
  {
    id: text().primaryKey(),
    stocktakeId: text().notNull(),
    orderId: text().notNull(),
    reference: text().notNull(),
    parcel: integer().notNull(),
    expected: integer().notNull(),
    seen: integer().notNull().default(0),
    seenBy: text().notNull().default(''),
    seenAt: text().notNull().default(''),
  },
  (t) => [
    uniqueIndex('idx_stocktake_parcel').on(t.stocktakeId, t.orderId, t.parcel),
  ],
);
