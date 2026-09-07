CREATE TABLE `credit_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`merchantId` text NOT NULL,
	`currency` text NOT NULL,
	`limitMinor` integer NOT NULL,
	`enabled` integer NOT NULL,
	`blockOverdue` integer NOT NULL,
	`dueDays` integer NOT NULL,
	`timezone` text NOT NULL,
	`revision` text NOT NULL,
	`updatedAt` text NOT NULL,
	`updatedBy` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_credit_merchant_currency` ON `credit_accounts` (`merchantId`,`currency`);--> statement-breakpoint
CREATE TABLE `credit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`merchantId` text NOT NULL,
	`currency` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_credit_event_merchant` ON `credit_events` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `credit_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`merchantId` text NOT NULL,
	`currency` text NOT NULL,
	`amount` integer NOT NULL,
	`payload` text NOT NULL,
	`payloadHash` text NOT NULL,
	`summary` text NOT NULL,
	`reason` text NOT NULL,
	`requesterId` text NOT NULL,
	`requesterName` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`createdAt` text NOT NULL,
	`reviewerId` text DEFAULT '' NOT NULL,
	`reviewerName` text DEFAULT '' NOT NULL,
	`reviewNote` text DEFAULT '' NOT NULL,
	`reviewedAt` text DEFAULT '' NOT NULL,
	`expiresAt` text DEFAULT '' NOT NULL,
	`usedAt` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_credit_request_merchant` ON `credit_requests` (`merchantId`,`status`,`createdAt`);