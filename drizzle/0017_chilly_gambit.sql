CREATE TABLE `approval_effects` (
	`id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff_approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`targetId` text NOT NULL,
	`summary` text NOT NULL,
	`payload` text NOT NULL,
	`payloadHash` text NOT NULL,
	`activeKey` text,
	`requesterId` text NOT NULL,
	`requesterName` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`reviewerId` text DEFAULT '' NOT NULL,
	`reviewerName` text DEFAULT '' NOT NULL,
	`reviewNote` text DEFAULT '' NOT NULL,
	`createdAt` text NOT NULL,
	`reviewedAt` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_approval_active` ON `staff_approvals` (`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_approval_status` ON `staff_approvals` (`status`,`createdAt`);--> statement-breakpoint
CREATE TABLE `staff_access` (
	`memberId` text PRIMARY KEY NOT NULL,
	`profile` text NOT NULL,
	`revision` text NOT NULL,
	`updatedAt` text NOT NULL,
	`updatedBy` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff_events` (
	`id` text PRIMARY KEY NOT NULL,
	`memberId` text NOT NULL,
	`profile` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`reason` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_staff_events_member` ON `staff_events` (`memberId`,`createdAt`);