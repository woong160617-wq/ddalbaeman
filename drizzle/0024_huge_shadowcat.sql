CREATE TABLE `hardware_events` (
	`id` text PRIMARY KEY NOT NULL,
	`ownerId` text NOT NULL,
	`profileId` text NOT NULL,
	`kind` text NOT NULL,
	`record` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_hardware_events_owner` ON `hardware_events` (`ownerId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `hardware_prints` (
	`id` text PRIMARY KEY NOT NULL,
	`ownerId` text NOT NULL,
	`orderId` text NOT NULL,
	`profileId` text NOT NULL,
	`profileRevision` text NOT NULL,
	`profileSnapshot` text NOT NULL,
	`waybillRevision` text NOT NULL,
	`lastMutation` text NOT NULL,
	`reference` text NOT NULL,
	`copies` integer NOT NULL,
	`status` text NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`note` text NOT NULL,
	`actorId` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_hardware_print_owner` ON `hardware_prints` (`ownerId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `hardware_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`ownerId` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`manufacturer` text NOT NULL,
	`model` text NOT NULL,
	`adapter` text NOT NULL,
	`config` text NOT NULL,
	`revision` text NOT NULL,
	`active` integer NOT NULL,
	`updatedAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_hardware_owner` ON `hardware_profiles` (`ownerId`,`kind`,`updatedAt`);