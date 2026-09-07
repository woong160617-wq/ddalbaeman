CREATE TABLE `ledger_closes` (
	`period` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`reportCurrency` text NOT NULL,
	`snapshot` text NOT NULL,
	`reason` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ledger_fx` (
	`id` text PRIMARY KEY NOT NULL,
	`period` text NOT NULL,
	`fromCurrency` text NOT NULL,
	`toCurrency` text NOT NULL,
	`rate` text NOT NULL,
	`rateDate` text NOT NULL,
	`source` text NOT NULL,
	`reason` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_ledger_fx_period_pair` ON `ledger_fx` (`period`,`fromCurrency`,`toCurrency`);--> statement-breakpoint
CREATE TABLE `ledger_settlements` (
	`id` text PRIMARY KEY NOT NULL,
	`voucherId` text NOT NULL,
	`targetType` text NOT NULL,
	`targetId` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`period` text NOT NULL,
	`businessDate` text NOT NULL,
	`reference` text NOT NULL,
	`reason` text NOT NULL,
	`payload` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`createdAt` text NOT NULL,
	FOREIGN KEY (`voucherId`) REFERENCES `ledger_vouchers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ledger_settlement_amount" CHECK("ledger_settlements"."amount">0 AND "ledger_settlements"."amount"<=1000000000000),
	CONSTRAINT "ledger_settlement_kind" CHECK("ledger_settlements"."kind" IN ('cash','offset'))
);
--> statement-breakpoint
CREATE INDEX `idx_ledger_settlements_voucher` ON `ledger_settlements` (`voucherId`);--> statement-breakpoint
CREATE INDEX `idx_ledger_settlements_period` ON `ledger_settlements` (`period`);--> statement-breakpoint
CREATE TABLE `ledger_vouchers` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text NOT NULL,
	`partnerId` text NOT NULL,
	`partnerName` text NOT NULL,
	`partnerKind` text NOT NULL,
	`invoiceId` text NOT NULL,
	`currency` text NOT NULL,
	`kind` text NOT NULL,
	`direction` text NOT NULL,
	`amount` integer NOT NULL,
	`settled` integer DEFAULT 0 NOT NULL,
	`period` text NOT NULL,
	`dueDate` text NOT NULL,
	`reason` text NOT NULL,
	`reference` text NOT NULL,
	`payload` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdName` text NOT NULL,
	`createdAt` text NOT NULL,
	`revision` text NOT NULL,
	CONSTRAINT "ledger_amount" CHECK("ledger_vouchers"."amount">0 AND "ledger_vouchers"."amount"<=1000000000000 AND "ledger_vouchers"."settled">=0 AND "ledger_vouchers"."settled"<="ledger_vouchers"."amount"),
	CONSTRAINT "ledger_direction" CHECK("ledger_vouchers"."direction" IN ('receivable','payable')),
	CONSTRAINT "ledger_kind" CHECK("ledger_vouchers"."kind" IN ('adjustment','refund'))
);
--> statement-breakpoint
CREATE INDEX `idx_ledger_partner_currency` ON `ledger_vouchers` (`partnerId`,`currency`);--> statement-breakpoint
CREATE INDEX `idx_ledger_period` ON `ledger_vouchers` (`period`);--> statement-breakpoint
CREATE INDEX `idx_ledger_invoice` ON `ledger_vouchers` (`invoiceId`);
--> statement-breakpoint
CREATE TRIGGER lock_insert_invoices BEFORE INSERT ON invoices WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=NEW.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_cost_entries BEFORE INSERT ON cost_entries WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=NEW.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_weight_adjustments BEFORE INSERT ON weight_adjustments WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=NEW.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_ledger_vouchers BEFORE INSERT ON ledger_vouchers WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=NEW.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_ledger_settlements BEFORE INSERT ON ledger_settlements WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=NEW.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_ledger_fx BEFORE INSERT ON ledger_fx WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=NEW.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_payments BEFORE INSERT ON payments WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=substr(datetime(NEW.createdAt,'+9 hours'),1,7)) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_cost_payments BEFORE INSERT ON cost_payments WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=substr(datetime(NEW.createdAt,'+9 hours'),1,7)) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_insert_adjustment_payments BEFORE INSERT ON adjustment_payments WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=substr(datetime(NEW.createdAt,'+9 hours'),1,7)) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_invoice_void BEFORE UPDATE OF status,total,period,partnerId,currency ON invoices WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=OLD.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER protect_invoice_vouchers BEFORE UPDATE OF status ON invoices WHEN NEW.status='void' AND EXISTS(SELECT 1 FROM ledger_vouchers WHERE invoiceId=OLD.id) BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_cost_change BEFORE UPDATE OF status,amount,period,allocationId ON cost_entries WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=OLD.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_payment_review BEFORE UPDATE OF status ON payments WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=substr(datetime(coalesce(NEW.confirmedAt,strftime('%Y-%m-%dT%H:%M:%fZ','now')),'+9 hours'),1,7)) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER history_update_ledger_closes BEFORE UPDATE ON ledger_closes WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_delete_ledger_closes BEFORE DELETE ON ledger_closes WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_update_ledger_fx BEFORE UPDATE ON ledger_fx WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_delete_ledger_fx BEFORE DELETE ON ledger_fx WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_update_ledger_settlements BEFORE UPDATE ON ledger_settlements WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_delete_ledger_settlements BEFORE DELETE ON ledger_settlements WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_update_cost_payments BEFORE UPDATE ON cost_payments WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_delete_cost_payments BEFORE DELETE ON cost_payments WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_update_adjustment_payments BEFORE UPDATE ON adjustment_payments WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_delete_adjustment_payments BEFORE DELETE ON adjustment_payments WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_voucher BEFORE UPDATE OF amount,period,partnerId,partnerName,partnerKind,invoiceId,currency,kind,direction,dueDate,reason,reference,payload,createdBy,createdName,createdAt ON ledger_vouchers WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_voucher_delete BEFORE DELETE ON ledger_vouchers WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER history_adjustment BEFORE UPDATE OF amount,period,invoiceId ON weight_adjustments WHEN 1=1 BEGIN SELECT RAISE(ABORT,'LEDGER_HISTORY_LOCKED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_delete_invoices BEFORE DELETE ON invoices WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=OLD.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_delete_cost_entries BEFORE DELETE ON cost_entries WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=OLD.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
--> statement-breakpoint
CREATE TRIGGER lock_delete_weight_adjustments BEFORE DELETE ON weight_adjustments WHEN EXISTS(SELECT 1 FROM ledger_closes WHERE period=OLD.period) BEGIN SELECT RAISE(ABORT,'LEDGER_PERIOD_CLOSED'); END;
