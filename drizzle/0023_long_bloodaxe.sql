CREATE TABLE `capacity_events` (
	`id` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`settings` text NOT NULL,
	`reason` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_capacity_event_flight` ON `capacity_events` (`flightId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `flight_capacity` (
	`flightId` text PRIMARY KEY NOT NULL,
	`grams` integer NOT NULL,
	`volumeMm3` integer NOT NULL,
	`boxes` integer NOT NULL,
	`warningPercent` integer NOT NULL,
	`revision` text NOT NULL,
	`updatedAt` text NOT NULL
);
