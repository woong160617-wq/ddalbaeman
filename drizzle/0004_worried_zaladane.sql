CREATE TABLE `flight_events` (
	`id` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`flightId`) REFERENCES `flights`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_flight_events_flight` ON `flight_events` (`flightId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `flight_rates` (
	`id` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`currency` text NOT NULL,
	`merchantUnit` text NOT NULL,
	`merchantRate` integer NOT NULL,
	`driverUnit` text NOT NULL,
	`driverRate` integer NOT NULL,
	`revision` text NOT NULL,
	`updatedAt` text NOT NULL,
	FOREIGN KEY (`flightId`) REFERENCES `flights`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "flight_rate_currency" CHECK("flight_rates"."currency" in ('KRW','CNY','USD','VND')),
	CONSTRAINT "flight_rate_units" CHECK("flight_rates"."merchantUnit" in ('kg','box','order') and "flight_rates"."driverUnit" in ('kg','box','order')),
	CONSTRAINT "flight_rate_amounts" CHECK("flight_rates"."merchantRate">0 and "flight_rates"."merchantRate"<=1000000000000 and "flight_rates"."driverRate">=0 and "flight_rates"."driverRate"<=1000000000000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_flight_rates_currency` ON `flight_rates` (`flightId`,`currency`);--> statement-breakpoint
CREATE TABLE `flights` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`airline` text NOT NULL,
	`origin` text NOT NULL,
	`destination` text NOT NULL,
	`departureAt` text NOT NULL,
	`arrivalAt` text NOT NULL,
	`cutoffAt` text NOT NULL,
	`timezone` text NOT NULL,
	`hubId` text NOT NULL,
	`status` text NOT NULL,
	`note` text NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	CONSTRAINT "flight_status" CHECK("flights"."status" in ('open','closed','departed','cancelled')),
	CONSTRAINT "flight_schedule" CHECK("flights"."cutoffAt"<"flights"."departureAt" and "flights"."departureAt"<"flights"."arrivalAt")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_flights_code_departure` ON `flights` (`code`,`departureAt`);--> statement-breakpoint
CREATE INDEX `idx_flights_hub_departure` ON `flights` (`hubId`,`departureAt`);--> statement-breakpoint
CREATE TABLE `order_flights` (
	`orderId` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`rateId` text NOT NULL,
	`currency` text NOT NULL,
	`code` text NOT NULL,
	`origin` text NOT NULL,
	`destination` text NOT NULL,
	`departureAt` text NOT NULL,
	`timezone` text NOT NULL,
	`merchantUnit` text NOT NULL,
	`merchantRate` integer NOT NULL,
	`merchantQuantity` real NOT NULL,
	`merchantAmount` integer NOT NULL,
	`driverUnit` text NOT NULL,
	`driverRate` integer NOT NULL,
	`driverQuantity` real NOT NULL,
	`driverAmount` integer NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`flightId`) REFERENCES `flights`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rateId`) REFERENCES `flight_rates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_order_flights_flight` ON `order_flights` (`flightId`,`orderId`);--> statement-breakpoint
ALTER TABLE `invoice_lines` ADD `calculation` text DEFAULT '' NOT NULL;