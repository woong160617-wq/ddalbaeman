CREATE TABLE `delivery_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`recipientName` text NOT NULL,
	`signatureKey` text NOT NULL,
	`signatureHash` text NOT NULL,
	`parcels` text NOT NULL,
	`actorId` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_receipts_order_time` ON `delivery_receipts` (`orderId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `receipt_items` (
	`id` text PRIMARY KEY NOT NULL,
	`receiptId` text NOT NULL,
	`orderId` text NOT NULL,
	`parcel` integer NOT NULL,
	FOREIGN KEY (`receiptId`) REFERENCES `delivery_receipts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_receipt_order_parcel` ON `receipt_items` (`orderId`,`parcel`);--> statement-breakpoint
CREATE INDEX `idx_receipt_items_receipt` ON `receipt_items` (`receiptId`);--> statement-breakpoint
CREATE TABLE `monitor_events` (
	`id` text PRIMARY KEY NOT NULL,
	`flagId` text NOT NULL,
	`action` text NOT NULL,
	`note` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_monitor_events_flag` ON `monitor_events` (`flagId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `monitor_flags` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`entityId` text NOT NULL,
	`reference` text NOT NULL,
	`detail` text NOT NULL,
	`status` text NOT NULL,
	`firstSeen` text NOT NULL,
	`lastSeen` text NOT NULL,
	`resolvedAt` text,
	`note` text DEFAULT '' NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_monitor_status_seen` ON `monitor_flags` (`status`,`firstSeen`);--> statement-breakpoint
CREATE TABLE `monitor_state` (
	`id` text PRIMARY KEY NOT NULL,
	`cutoffMinutes` integer DEFAULT 60 NOT NULL,
	`staleHours` integer DEFAULT 24 NOT NULL,
	`expiryHours` integer DEFAULT 24 NOT NULL,
	`lastChecked` text DEFAULT '' NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bulk_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`merchantId` text NOT NULL,
	`actorId` text NOT NULL,
	`filename` text NOT NULL,
	`fileHash` text NOT NULL,
	`flightId` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_bulk_merchant_created` ON `bulk_batches` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `bulk_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`merchantId` text NOT NULL,
	`externalRef` text NOT NULL,
	`sourceHash` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bulk_merchant_ref` ON `bulk_keys` (`merchantId`,`externalRef`);--> statement-breakpoint
CREATE TABLE `bulk_rows` (
	`id` text PRIMARY KEY NOT NULL,
	`batchId` text NOT NULL,
	`rowNumber` integer NOT NULL,
	`externalRef` text NOT NULL,
	`orderId` text NOT NULL,
	`sourceHash` text NOT NULL,
	`payload` text NOT NULL,
	`currency` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`error` text NOT NULL,
	`updatedAt` text NOT NULL,
	FOREIGN KEY (`batchId`) REFERENCES `bulk_batches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bulk_row_number` ON `bulk_rows` (`batchId`,`rowNumber`);--> statement-breakpoint
CREATE TABLE `claim_events` (
	`id` text PRIMARY KEY NOT NULL,
	`claimId` text NOT NULL,
	`action` text NOT NULL,
	`note` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`payload` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`claimId`) REFERENCES `shipment_claims`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_claim_events_claim` ON `claim_events` (`claimId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `claim_files` (
	`id` text PRIMARY KEY NOT NULL,
	`claimId` text NOT NULL,
	`filename` text NOT NULL,
	`storageKey` text NOT NULL,
	`size` integer NOT NULL,
	`mime` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`claimId`) REFERENCES `shipment_claims`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_claim_files_claim` ON `claim_files` (`claimId`);--> statement-breakpoint
CREATE TABLE `shipment_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`merchantId` text NOT NULL,
	`reference` text NOT NULL,
	`kind` text NOT NULL,
	`parcels` text NOT NULL,
	`description` text NOT NULL,
	`status` text NOT NULL,
	`activeKey` text,
	`assignedTo` text,
	`dueAt` text NOT NULL,
	`resolution` text DEFAULT '' NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`currency` text NOT NULL,
	`replacementOrderId` text DEFAULT '' NOT NULL,
	`transactionRef` text DEFAULT '' NOT NULL,
	`createdBy` text NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_claim_active_order_kind` ON `shipment_claims` (`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_claim_merchant_created` ON `shipment_claims` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_claim_status_due` ON `shipment_claims` (`status`,`dueAt`);