CREATE TABLE `registration_events` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_registration_events_user` ON `registration_events` (`userId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `registrations` (
	`userId` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`company` text NOT NULL,
	`phone` text NOT NULL,
	`address` text NOT NULL,
	`country` text NOT NULL,
	`businessNumber` text NOT NULL,
	`vehicle` text NOT NULL,
	`note` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`partnerId` text,
	`reviewNote` text DEFAULT '' NOT NULL,
	`reviewedBy` text,
	`reviewedAt` text,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`revision` text NOT NULL,
	CONSTRAINT "registration_role" CHECK("registrations"."role" in ('admin','merchant','driver')),
	CONSTRAINT "registration_status" CHECK("registrations"."status" in ('pending','approved','rejected'))
);
--> statement-breakpoint
CREATE INDEX `idx_registrations_status_created` ON `registrations` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_customers_merchant_updated` ON `customers` (`merchantId`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `idx_orders_merchant_created` ON `orders` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_orders_offer_hub_deadline` ON `orders` (`status`,`hubId`,`deadline`);