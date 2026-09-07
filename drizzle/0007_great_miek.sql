CREATE TABLE `tracking_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`attempts` integer NOT NULL,
	`expiresAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_tracking_limits_expiry` ON `tracking_limits` (`expiresAt`);--> statement-breakpoint
CREATE TABLE `waybill_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`documentJson` text NOT NULL,
	`requestHash` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL,
	`reason` text NOT NULL,
	`attemptId` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_waybill_order_time` ON `waybill_revisions` (`orderId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `waybills` (
	`orderId` text PRIMARY KEY NOT NULL,
	`revision` text NOT NULL
);
