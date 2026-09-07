CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`name` text NOT NULL,
	`size` integer NOT NULL,
	`contentType` text NOT NULL,
	`storageKey` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_attachments_order` ON `attachments` (`orderId`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`merchantId` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`address` text NOT NULL,
	`updatedAt` text NOT NULL,
	FOREIGN KEY (`merchantId`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_customers_merchant_contact` ON `customers` (`merchantId`,`name`,`phone`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_events_order` ON `events` (`orderId`);--> statement-breakpoint
CREATE TABLE `hubs` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`company` text NOT NULL,
	`address` text NOT NULL,
	`phone` text NOT NULL,
	`cutoff` text NOT NULL,
	`timezone` text DEFAULT 'Asia/Seoul' NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invites` (
	`id` text PRIMARY KEY NOT NULL,
	`tokenHash` text NOT NULL,
	`role` text NOT NULL,
	`partnerId` text NOT NULL,
	`expiresAt` text NOT NULL,
	`usedBy` text,
	FOREIGN KEY (`partnerId`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_invites_hash` ON `invites` (`tokenHash`);--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`partnerId` text,
	`active` integer DEFAULT 1 NOT NULL,
	CONSTRAINT "member_role" CHECK("members"."role" in ('admin','merchant','driver'))
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`reference` text NOT NULL,
	`merchantId` text NOT NULL,
	`merchantName` text NOT NULL,
	`customerName` text NOT NULL,
	`customerPhone` text NOT NULL,
	`customerAddress` text NOT NULL,
	`pickupAddress` text NOT NULL,
	`pickupPhone` text NOT NULL,
	`hubId` text NOT NULL,
	`driverId` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`resumeStatus` text,
	`boxes` integer NOT NULL,
	`weight` real NOT NULL,
	`items` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`deadline` text NOT NULL,
	`pickupAt` text NOT NULL,
	`fee` integer DEFAULT 0 NOT NULL,
	`qrToken` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`pickedCount` integer DEFAULT 0 NOT NULL,
	`receivedCount` integer DEFAULT 0 NOT NULL,
	`issue` text DEFAULT '' NOT NULL,
	`lastMutation` text NOT NULL,
	FOREIGN KEY (`merchantId`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hubId`) REFERENCES `hubs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`driverId`) REFERENCES `partners`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "order_status" CHECK("orders"."status" in ('pending','assigned','picked_up','arrived','received','issue','cancelled')),
	CONSTRAINT "order_boxes" CHECK("orders"."boxes" between 1 and 300)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_orders_reference` ON `orders` (`reference`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_orders_qr` ON `orders` (`qrToken`);--> statement-breakpoint
CREATE INDEX `idx_orders_merchant` ON `orders` (`merchantId`);--> statement-breakpoint
CREATE INDEX `idx_orders_driver_status` ON `orders` (`driverId`,`status`);--> statement-breakpoint
CREATE INDEX `idx_orders_status_deadline` ON `orders` (`status`,`deadline`);--> statement-breakpoint
CREATE TABLE `partners` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`address` text NOT NULL,
	`hubId` text,
	`vehicle` text DEFAULT '' NOT NULL,
	`capacity` integer DEFAULT 100 NOT NULL,
	`available` integer DEFAULT 1 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`hubId`) REFERENCES `hubs`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "partner_kind" CHECK("partners"."kind" in ('merchant','driver'))
);
--> statement-breakpoint
CREATE TABLE `scans` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`stage` text NOT NULL,
	`parcel` integer NOT NULL,
	`actorId` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "scan_stage" CHECK("scans"."stage" in ('pickup','receive'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_scans_order_stage_parcel` ON `scans` (`orderId`,`stage`,`parcel`);