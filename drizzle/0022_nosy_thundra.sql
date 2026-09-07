CREATE TABLE `mapping_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`ownerId` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`spec` text NOT NULL,
	`revision` text NOT NULL,
	`active` integer NOT NULL,
	`updatedAt` text NOT NULL,
	`actorName` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_mapping_owner_kind` ON `mapping_profiles` (`ownerId`,`kind`,`updatedAt`);--> statement-breakpoint
CREATE TABLE `mapping_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`profileId` text NOT NULL,
	`snapshot` text NOT NULL,
	`reason` text NOT NULL,
	`actorId` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_mapping_revision_profile` ON `mapping_revisions` (`profileId`,`createdAt`);--> statement-breakpoint
ALTER TABLE `packing_exports` ADD `mappingSnapshot` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `bulk_batches` ADD `mappingSnapshot` text DEFAULT '' NOT NULL;