CREATE TABLE `robot_events` (
	`id` text PRIMARY KEY NOT NULL,
	`runId` text NOT NULL,
	`operator` text NOT NULL,
	`action` text NOT NULL,
	`phase` text NOT NULL,
	`robot` text NOT NULL,
	`reason` text NOT NULL,
	`loaded` integer NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`runId`) REFERENCES `robot_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_robot_history` ON `robot_events` (`runId`,`at`);--> statement-breakpoint
CREATE TABLE `robot_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text,
	`orderRevision` text,
	`reference` text NOT NULL,
	`activeOrder` text,
	`activeRobot` text,
	`robot` text NOT NULL,
	`boxes` integer NOT NULL,
	`weight` real NOT NULL,
	`loaded` integer NOT NULL,
	`phase` text NOT NULL,
	`scenario` text NOT NULL,
	`reason` text NOT NULL,
	`started` integer NOT NULL,
	`progress` integer NOT NULL,
	`failures` integer NOT NULL,
	`pin` text NOT NULL,
	`revision` text NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_robot_order` ON `robot_runs` (`activeOrder`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_robot_busy` ON `robot_runs` (`activeRobot`);--> statement-breakpoint
CREATE INDEX `idx_robot_recent` ON `robot_runs` (`updated`);