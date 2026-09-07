CREATE TABLE `billing_events` (
	`id` text PRIMARY KEY NOT NULL,
	`invoiceId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_billing_events_invoice` ON `billing_events` (`invoiceId`);--> statement-breakpoint
CREATE TABLE `billing_preferences` (
	`partnerId` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`updatedAt` text NOT NULL,
	CONSTRAINT "preference_mode" CHECK("billing_preferences"."mode" in ('per_order','monthly'))
);
--> statement-breakpoint
CREATE TABLE `invoice_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`invoiceId` text NOT NULL,
	`orderId` text NOT NULL,
	`reference` text NOT NULL,
	`amount` integer NOT NULL,
	`activeKey` text,
	FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "line_amount" CHECK("invoice_lines"."amount">0 and "invoice_lines"."amount"<=1000000000000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_invoice_line_active` ON `invoice_lines` (`activeKey`);--> statement-breakpoint
CREATE INDEX `idx_invoice_lines_invoice` ON `invoice_lines` (`invoiceId`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text NOT NULL,
	`partnerId` text NOT NULL,
	`partnerName` text NOT NULL,
	`direction` text NOT NULL,
	`currency` text NOT NULL,
	`mode` text NOT NULL,
	`period` text NOT NULL,
	`dueDate` text NOT NULL,
	`total` integer NOT NULL,
	`paid` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'issued' NOT NULL,
	`memo` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdAt` text NOT NULL,
	`lastMutation` text NOT NULL,
	CONSTRAINT "invoice_amount" CHECK("invoices"."total">0 and "invoices"."total"<=100000000000000 and "invoices"."paid">=0 and "invoices"."paid"<="invoices"."total"),
	CONSTRAINT "invoice_direction" CHECK("invoices"."direction" in ('receivable','payable')),
	CONSTRAINT "invoice_currency" CHECK("invoices"."currency" in ('KRW','CNY','USD','VND')),
	CONSTRAINT "invoice_mode" CHECK("invoices"."mode" in ('per_order','monthly')),
	CONSTRAINT "invoice_status" CHECK("invoices"."status" in ('issued','void'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_invoice_number` ON `invoices` (`number`);--> statement-breakpoint
CREATE INDEX `idx_invoice_partner_period` ON `invoices` (`partnerId`,`period`);--> statement-breakpoint
CREATE INDEX `idx_invoice_period_currency` ON `invoices` (`period`,`currency`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`invoiceId` text NOT NULL,
	`amount` integer NOT NULL,
	`method` text NOT NULL,
	`reference` text NOT NULL,
	`memo` text NOT NULL,
	`status` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdAt` text NOT NULL,
	`confirmedBy` text,
	`confirmedAt` text,
	FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payment_amount" CHECK("payments"."amount">0 and "payments"."amount"<=1000000000000),
	CONSTRAINT "payment_status" CHECK("payments"."status" in ('pending','confirmed','rejected'))
);
--> statement-breakpoint
CREATE INDEX `idx_payments_invoice` ON `payments` (`invoiceId`);--> statement-breakpoint
CREATE INDEX `idx_payments_confirmed` ON `payments` (`confirmedAt`);