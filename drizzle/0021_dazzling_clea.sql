CREATE TABLE `customs_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`merchantId` text NOT NULL,
	`invoiceNo` text NOT NULL,
	`packingId` text NOT NULL,
	`draftRevision` text NOT NULL,
	`sourceHash` text NOT NULL,
	`snapshot` text NOT NULL,
	`currency` text NOT NULL,
	`total` integer NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_customs_order_created` ON `customs_documents` (`orderId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `idx_customs_merchant_created` ON `customs_documents` (`merchantId`,`createdAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_customs_source` ON `customs_documents` (`orderId`,`sourceHash`);--> statement-breakpoint
CREATE TABLE `customs_drafts` (
	`orderId` text PRIMARY KEY NOT NULL,
	`packingId` text NOT NULL,
	`revision` text NOT NULL,
	`payload` text NOT NULL,
	`updatedBy` text NOT NULL,
	`updatedName` text NOT NULL,
	`updatedAt` text NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER customs_document_immutable_update BEFORE UPDATE ON customs_documents BEGIN SELECT RAISE(ABORT,'CUSTOMS_DOCUMENT_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER customs_document_immutable_delete BEFORE DELETE ON customs_documents BEGIN SELECT RAISE(ABORT,'CUSTOMS_DOCUMENT_IMMUTABLE'); END;
