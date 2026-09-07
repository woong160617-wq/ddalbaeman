CREATE TABLE `external_events` (
	`id` text PRIMARY KEY NOT NULL,
	`providerId` text NOT NULL,
	`providerName` text NOT NULL,
	`providerRevision` text NOT NULL,
	`externalId` text NOT NULL,
	`fingerprint` text NOT NULL,
	`refType` text NOT NULL,
	`reference` text NOT NULL,
	`code` text NOT NULL,
	`stage` text NOT NULL,
	`occurredAt` text NOT NULL,
	`location` text NOT NULL,
	`note` text NOT NULL,
	`source` text NOT NULL,
	`filename` text NOT NULL,
	`status` text NOT NULL,
	`targetId` text NOT NULL,
	`error` text NOT NULL,
	`attempts` integer NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_external_provider_event` ON `external_events` (`providerId`,`externalId`);--> statement-breakpoint
CREATE INDEX `idx_external_status_updated` ON `external_events` (`status`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `idx_external_target_time` ON `external_events` (`refType`,`targetId`,`occurredAt`);--> statement-breakpoint
CREATE TABLE `external_notices` (
	`id` text PRIMARY KEY NOT NULL,
	`eventId` text NOT NULL,
	`merchantId` text NOT NULL,
	`merchantName` text NOT NULL,
	`providerName` text NOT NULL,
	`reference` text NOT NULL,
	`stage` text NOT NULL,
	`occurredAt` text NOT NULL,
	`location` text NOT NULL,
	`note` text NOT NULL,
	`readAt` text NOT NULL,
	`externalStatus` text NOT NULL,
	`channel` text NOT NULL,
	`receipt` text NOT NULL,
	`withdrawn` integer NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_external_notice_event_merchant` ON `external_notices` (`eventId`,`merchantId`);--> statement-breakpoint
CREATE INDEX `idx_external_notice_merchant` ON `external_notices` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `integration_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`subjectId` text NOT NULL,
	`action` text NOT NULL,
	`record` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_integration_audit_subject` ON `integration_audit` (`subjectId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `integration_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`adapter` text NOT NULL,
	`codes` text NOT NULL,
	`revision` text NOT NULL,
	`active` integer NOT NULL,
	`updatedAt` text NOT NULL
);
