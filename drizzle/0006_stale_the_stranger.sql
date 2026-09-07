CREATE TABLE `packing_exports` (
	`id` text PRIMARY KEY NOT NULL,
	`requestHash` text NOT NULL,
	`flightId` text,
	`flightCode` text NOT NULL,
	`masterNumber` text NOT NULL,
	`scope` text NOT NULL,
	`sourcesJson` text NOT NULL,
	`orderCount` integer NOT NULL,
	`boxCount` integer NOT NULL,
	`itemCount` integer NOT NULL,
	`grossGrams` integer NOT NULL,
	`netGrams` integer NOT NULL,
	`volumeMm3` integer NOT NULL,
	`sourceKey` text NOT NULL,
	`filename` text NOT NULL,
	`createdBy` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_packing_exports_flight_time` ON `packing_exports` (`flightId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `packing_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`documentJson` text NOT NULL,
	`sourceName` text NOT NULL,
	`sourceKey` text NOT NULL,
	`sourceSize` integer NOT NULL,
	`sourceHash` text NOT NULL,
	`boxCount` integer NOT NULL,
	`itemCount` integer NOT NULL,
	`grossGrams` integer NOT NULL,
	`netGrams` integer NOT NULL,
	`volumeMm3` integer NOT NULL,
	`unitsJson` text NOT NULL,
	`createdBy` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL,
	`reason` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_packing_revisions_order_time` ON `packing_revisions` (`orderId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `packings` (
	`orderId` text PRIMARY KEY NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL
);
