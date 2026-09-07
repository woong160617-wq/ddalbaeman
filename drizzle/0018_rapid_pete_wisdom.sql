CREATE TABLE `warehouse_stocktake_items` (
	`id` text PRIMARY KEY NOT NULL,
	`stocktakeId` text NOT NULL,
	`orderId` text NOT NULL,
	`reference` text NOT NULL,
	`parcel` integer NOT NULL,
	`expected` integer NOT NULL,
	`seen` integer DEFAULT 0 NOT NULL,
	`seenBy` text DEFAULT '' NOT NULL,
	`seenAt` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_stocktake_parcel` ON `warehouse_stocktake_items` (`stocktakeId`,`orderId`,`parcel`);--> statement-breakpoint
CREATE TABLE `warehouse_stocktakes` (
	`id` text PRIMARY KEY NOT NULL,
	`binId` text NOT NULL,
	`activeKey` text,
	`status` text DEFAULT 'open' NOT NULL,
	`note` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL,
	`closedBy` text DEFAULT '' NOT NULL,
	`closedName` text DEFAULT '' NOT NULL,
	`closedAt` text DEFAULT '' NOT NULL,
	`closeNote` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_stocktake_open_bin` ON `warehouse_stocktakes` (`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_stocktake_created` ON `warehouse_stocktakes` (`createdAt`);--> statement-breakpoint
CREATE TABLE `warehouse_bins` (
	`id` text PRIMARY KEY NOT NULL,
	`hubId` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`qrToken` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`revision` text NOT NULL,
	`updatedAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bin_hub_code` ON `warehouse_bins` (`hubId`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bin_qr` ON `warehouse_bins` (`qrToken`);--> statement-breakpoint
CREATE TABLE `warehouse_moves` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`parcel` integer NOT NULL,
	`fromBin` text,
	`toBin` text,
	`action` text NOT NULL,
	`note` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`payload` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_move_parcel` ON `warehouse_moves` (`orderId`,`parcel`,`createdAt`);--> statement-breakpoint
CREATE TABLE `warehouse_positions` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`parcel` integer NOT NULL,
	`binId` text,
	`placedAt` text NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_position_parcel` ON `warehouse_positions` (`orderId`,`parcel`);--> statement-breakpoint
CREATE INDEX `idx_position_bin` ON `warehouse_positions` (`binId`,`placedAt`);