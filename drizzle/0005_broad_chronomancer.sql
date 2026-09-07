CREATE TABLE `deliveries` (
	`orderId` text PRIMARY KEY NOT NULL,
	`driverId` text NOT NULL,
	`driverName` text NOT NULL,
	`status` text NOT NULL,
	`scannedCount` integer DEFAULT 0 NOT NULL,
	`recipientName` text DEFAULT '' NOT NULL,
	`signatureKey` text DEFAULT '' NOT NULL,
	`signatureType` text DEFAULT '' NOT NULL,
	`signatureHash` text DEFAULT '' NOT NULL,
	`deliveredAt` text,
	`completedBy` text,
	`requestId` text,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	CONSTRAINT "delivery_status" CHECK("deliveries"."status" in ('assigned','in_transit','delivered'))
);
--> statement-breakpoint
CREATE INDEX `idx_deliveries_driver_status` ON `deliveries` (`driverId`,`status`);--> statement-breakpoint
CREATE TABLE `delivery_scans` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`parcel` integer NOT NULL,
	`actorId` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_delivery_scans_order_parcel` ON `delivery_scans` (`orderId`,`parcel`);--> statement-breakpoint
CREATE TABLE `flight_masters` (
	`flightId` text PRIMARY KEY NOT NULL,
	`masterNumber` text NOT NULL,
	`trackingUrl` text NOT NULL,
	`stage` text NOT NULL,
	`occurredAt` text NOT NULL,
	`location` text NOT NULL,
	`note` text NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	CONSTRAINT "master_stage" CHECK("flight_masters"."stage" in ('registered','departed','arrived','customs_released'))
);
--> statement-breakpoint
CREATE INDEX `idx_flight_masters_number` ON `flight_masters` (`masterNumber`);--> statement-breakpoint
CREATE TABLE `master_events` (
	`id` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`masterNumber` text NOT NULL,
	`stage` text NOT NULL,
	`occurredAt` text NOT NULL,
	`location` text NOT NULL,
	`note` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_master_events_flight_time` ON `master_events` (`flightId`,`occurredAt`);--> statement-breakpoint
CREATE TABLE `company_notices` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text NOT NULL,
	`alertId` text NOT NULL,
	`merchantId` text NOT NULL,
	`merchantName` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`flightCode` text NOT NULL,
	`masterNumber` text NOT NULL,
	`origin` text NOT NULL,
	`destination` text NOT NULL,
	`departureAt` text NOT NULL,
	`timezone` text NOT NULL,
	`generation` text NOT NULL,
	`createdAt` text NOT NULL,
	`readAt` text,
	`readBy` text,
	CONSTRAINT "notice_kind" CHECK("company_notices"."kind" in ('issued','resolved'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_company_notices_alert_merchant_kind` ON `company_notices` (`alertId`,`merchantId`,`kind`);--> statement-breakpoint
CREATE INDEX `idx_company_notices_merchant_created` ON `company_notices` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_company_notices_generation` ON `company_notices` (`generation`);--> statement-breakpoint
CREATE TABLE `flight_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`type` text NOT NULL,
	`severity` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`resolution` text DEFAULT '' NOT NULL,
	`revision` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdAt` text NOT NULL,
	`resolvedAt` text,
	CONSTRAINT "flight_alert_status" CHECK("flight_alerts"."status" in ('active','resolved')),
	CONSTRAINT "flight_alert_severity" CHECK("flight_alerts"."severity" in ('warning','critical'))
);
--> statement-breakpoint
CREATE INDEX `idx_flight_alerts_flight_status` ON `flight_alerts` (`flightId`,`status`);--> statement-breakpoint
CREATE INDEX `idx_flight_alerts_status_created` ON `flight_alerts` (`status`,`createdAt`);--> statement-breakpoint
CREATE TABLE `notice_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`noticeId` text NOT NULL,
	`orderId` text NOT NULL,
	`reference` text NOT NULL,
	`boxes` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_notice_orders_notice_order` ON `notice_orders` (`noticeId`,`orderId`);