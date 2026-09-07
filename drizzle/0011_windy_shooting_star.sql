CREATE TABLE `adjustment_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`adjustmentId` text NOT NULL,
	`amount` integer NOT NULL,
	`reference` text NOT NULL,
	`memo` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`adjustmentId`) REFERENCES `weight_adjustments`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "adjustment_payment_amount" CHECK("adjustment_payments"."amount">0 and "adjustment_payments"."amount"<=1000000000000)
);
--> statement-breakpoint
CREATE INDEX `idx_adjustment_payment_parent` ON `adjustment_payments` (`adjustmentId`);--> statement-breakpoint
CREATE TABLE `measurement_files` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`name` text NOT NULL,
	`size` integer NOT NULL,
	`contentType` text NOT NULL,
	`storageKey` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_measurement_files_order` ON `measurement_files` (`orderId`);--> statement-breakpoint
CREATE TABLE `measurement_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`merchantId` text NOT NULL,
	`currency` text NOT NULL,
	`beforeSnapshot` text NOT NULL,
	`afterSnapshot` text NOT NULL,
	`evidenceIds` text NOT NULL,
	`reason` text NOT NULL,
	`delta` integer NOT NULL,
	`status` text NOT NULL,
	`pendingKey` text,
	`baseId` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL,
	`reviewedBy` text,
	`reviewedName` text,
	`reviewedAt` text,
	`reviewReason` text DEFAULT '' NOT NULL,
	CONSTRAINT "measurement_status" CHECK("measurement_reviews"."status" in ('pending','approved','rejected')),
	CONSTRAINT "measurement_pending" CHECK(("measurement_reviews"."status"='pending' and "measurement_reviews"."pendingKey"="measurement_reviews"."orderId") or ("measurement_reviews"."status"<>'pending' and "measurement_reviews"."pendingKey" is null)),
	CONSTRAINT "measurement_currency" CHECK("measurement_reviews"."currency" in ('KRW','CNY','USD','VND'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_measurement_pending` ON `measurement_reviews` (`pendingKey`);--> statement-breakpoint
CREATE INDEX `idx_measurement_order_status` ON `measurement_reviews` (`orderId`,`status`,`reviewedAt`);--> statement-breakpoint
CREATE INDEX `idx_measurement_merchant_status` ON `measurement_reviews` (`merchantId`,`status`,`createdAt`);--> statement-breakpoint
CREATE TABLE `weight_adjustments` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`merchantId` text NOT NULL,
	`currency` text NOT NULL,
	`invoiceId` text NOT NULL,
	`reference` text NOT NULL,
	`period` text NOT NULL,
	`amount` integer NOT NULL,
	`settled` integer DEFAULT 0 NOT NULL,
	`createdAt` text NOT NULL,
	`lastMutation` text NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `measurement_reviews`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "adjustment_amount" CHECK("weight_adjustments"."amount"<>0 and abs("weight_adjustments"."amount")<=1000000000000 and "weight_adjustments"."settled">=0 and "weight_adjustments"."settled"<=abs("weight_adjustments"."amount")),
	CONSTRAINT "adjustment_currency" CHECK("weight_adjustments"."currency" in ('KRW','CNY','USD','VND'))
);
--> statement-breakpoint
CREATE INDEX `idx_adjustment_order` ON `weight_adjustments` (`orderId`);--> statement-breakpoint
CREATE INDEX `idx_adjustment_merchant_period` ON `weight_adjustments` (`merchantId`,`period`);--> statement-breakpoint
CREATE INDEX `idx_adjustment_invoice` ON `weight_adjustments` (`invoiceId`);