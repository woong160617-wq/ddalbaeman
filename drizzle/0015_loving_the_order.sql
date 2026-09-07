CREATE TABLE `ops_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`outcome` text NOT NULL,
	`detail` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL,
	`requestHash` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_ops_checks_created` ON `ops_checks` (`createdAt`);--> statement-breakpoint
CREATE TABLE `ops_metrics` (
	`hour` text NOT NULL,
	`route` text NOT NULL,
	`status` integer NOT NULL,
	`bucket` integer NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`hour`, `route`, `status`, `bucket`)
);
