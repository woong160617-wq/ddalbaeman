CREATE TABLE `cost_allocations` (
	`runId` text NOT NULL,
	`position` integer NOT NULL,
	`orderId` text,
	`merchantId` text,
	`merchantName` text NOT NULL,
	`reference` text NOT NULL,
	`basis` real NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`runId`, `position`),
	FOREIGN KEY (`runId`) REFERENCES `cost_runs`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cost_allocation_amount" CHECK("cost_allocations"."amount">=0 and "cost_allocations"."amount"<=1000000000000)
);
--> statement-breakpoint
CREATE INDEX `idx_cost_allocation_order` ON `cost_allocations` (`orderId`);--> statement-breakpoint
CREATE TABLE `cost_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`supplierId` text NOT NULL,
	`supplierName` text NOT NULL,
	`flightId` text NOT NULL,
	`flightCode` text NOT NULL,
	`category` text NOT NULL,
	`currency` text NOT NULL,
	`amount` integer NOT NULL,
	`paid` integer DEFAULT 0 NOT NULL,
	`documentNo` text NOT NULL,
	`lineNumber` integer NOT NULL,
	`period` text NOT NULL,
	`dueDate` text NOT NULL,
	`note` text NOT NULL,
	`status` text NOT NULL,
	`allocationId` text NOT NULL,
	`revision` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL,
	`requestPayload` text NOT NULL,
	`activeKey` text,
	FOREIGN KEY (`supplierId`) REFERENCES `cost_suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cost_amount" CHECK("cost_entries"."amount">0 and "cost_entries"."amount"<=1000000000000 and "cost_entries"."paid">=0 and "cost_entries"."paid"<="cost_entries"."amount"),
	CONSTRAINT "cost_status" CHECK("cost_entries"."status" in ('posted','void')),
	CONSTRAINT "cost_currency" CHECK("cost_entries"."currency" in ('KRW','CNY','USD','VND'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_cost_active_document` ON `cost_entries` (`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_cost_period_currency` ON `cost_entries` (`period`,`currency`);--> statement-breakpoint
CREATE INDEX `idx_cost_flight` ON `cost_entries` (`flightId`,`status`);--> statement-breakpoint
CREATE INDEX `idx_cost_supplier` ON `cost_entries` (`supplierId`,`status`);--> statement-breakpoint
CREATE TABLE `cost_events` (
	`id` text PRIMARY KEY NOT NULL,
	`costId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`costId`) REFERENCES `cost_entries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_cost_event_parent` ON `cost_events` (`costId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `cost_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`costId` text NOT NULL,
	`amount` integer NOT NULL,
	`reference` text NOT NULL,
	`memo` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`costId`) REFERENCES `cost_entries`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cost_payment_amount" CHECK("cost_payments"."amount">0 and "cost_payments"."amount"<=1000000000000)
);
--> statement-breakpoint
CREATE INDEX `idx_cost_payment_parent` ON `cost_payments` (`costId`);--> statement-breakpoint
CREATE INDEX `idx_cost_payment_date` ON `cost_payments` (`createdAt`);--> statement-breakpoint
CREATE TABLE `cost_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`costId` text NOT NULL,
	`method` text NOT NULL,
	`scope` text NOT NULL,
	`payload` text NOT NULL,
	`reason` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`costId`) REFERENCES `cost_entries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_cost_run_parent` ON `cost_runs` (`costId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `cost_suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`contact` text NOT NULL,
	`note` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	CONSTRAINT "cost_supplier_active" CHECK("cost_suppliers"."active" in (0,1))
);
--> statement-breakpoint
CREATE INDEX `idx_cost_suppliers_active_name` ON `cost_suppliers` (`active`,`name`);