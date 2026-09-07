CREATE TABLE `consol_events` (
	`id` text PRIMARY KEY NOT NULL,
	`consolId` text NOT NULL,
	`action` text NOT NULL,
	`reason` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`payload` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`consolId`) REFERENCES `consols`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_consol_events_group` ON `consol_events` (`consolId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `consol_items` (
	`id` text PRIMARY KEY NOT NULL,
	`consolId` text NOT NULL,
	`orderId` text NOT NULL,
	`activeKey` text,
	`reference` text NOT NULL,
	`merchantName` text NOT NULL,
	`boxes` integer NOT NULL,
	`weight` real NOT NULL,
	`packingRevision` text DEFAULT '' NOT NULL,
	`createdAt` text NOT NULL,
	`removedAt` text,
	`removeReason` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`consolId`) REFERENCES `consols`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_consol_active_order` ON `consol_items` (`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_consol_items_group` ON `consol_items` (`consolId`,`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_consol_items_order` ON `consol_items` (`orderId`);--> statement-breakpoint
CREATE TABLE `consols` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text NOT NULL,
	`flightId` text NOT NULL,
	`provider` text NOT NULL,
	`note` text NOT NULL,
	`status` text NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	CONSTRAINT "consol_status" CHECK("consols"."status" in ('draft','sealed','loaded','void'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_consol_number` ON `consols` (`number`);--> statement-breakpoint
CREATE INDEX `idx_consol_flight_status` ON `consols` (`flightId`,`status`);--> statement-breakpoint
CREATE TABLE `order_routes` (
	`orderId` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`billingDeadline` text NOT NULL,
	`revision` text NOT NULL,
	`updatedAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_order_routes_flight` ON `order_routes` (`flightId`,`orderId`);--> statement-breakpoint
CREATE TABLE `route_change_items` (
	`id` text PRIMARY KEY NOT NULL,
	`changeId` text NOT NULL,
	`orderId` text NOT NULL,
	`reference` text NOT NULL,
	`oldDeadline` text NOT NULL,
	`newDeadline` text NOT NULL,
	`sourceConsol` text NOT NULL,
	`sourceMaster` text NOT NULL,
	`targetMaster` text NOT NULL,
	FOREIGN KEY (`changeId`) REFERENCES `route_changes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_route_items_change` ON `route_change_items` (`changeId`);--> statement-breakpoint
CREATE INDEX `idx_route_items_order` ON `route_change_items` (`orderId`);--> statement-breakpoint
CREATE TABLE `route_changes` (
	`id` text PRIMARY KEY NOT NULL,
	`sourceFlightId` text NOT NULL,
	`targetFlightId` text NOT NULL,
	`sourceCode` text NOT NULL,
	`targetCode` text NOT NULL,
	`reason` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`payload` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_route_changes_source` ON `route_changes` (`sourceFlightId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_route_changes_target` ON `route_changes` (`targetFlightId`,`createdAt`);--> statement-breakpoint
CREATE VIEW `shipment_flights` AS SELECT b.orderId,b.flightId FROM order_flights b WHERE NOT EXISTS(SELECT 1 FROM order_routes r WHERE r.orderId=b.orderId) UNION ALL SELECT r.orderId,r.flightId FROM order_routes r;