CREATE TABLE `flight_contracts` (
	`id` text PRIMARY KEY NOT NULL,
	`flightId` text NOT NULL,
	`merchantId` text NOT NULL,
	`currency` text NOT NULL,
	`name` text NOT NULL,
	`validFrom` text NOT NULL,
	`validUntil` text NOT NULL,
	`unit` text NOT NULL,
	`tiers` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`revision` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	FOREIGN KEY (`flightId`) REFERENCES `flights`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "contract_window" CHECK("flight_contracts"."validFrom"<"flight_contracts"."validUntil"),
	CONSTRAINT "contract_active" CHECK("flight_contracts"."active" in (0,1)),
	CONSTRAINT "contract_currency" CHECK("flight_contracts"."currency" in ('KRW','CNY','USD','VND')),
	CONSTRAINT "contract_unit" CHECK("flight_contracts"."unit" in ('kg','box','order'))
);
--> statement-breakpoint
CREATE INDEX `idx_contract_match` ON `flight_contracts` (`flightId`,`merchantId`,`currency`,`active`,`validFrom`,`validUntil`);--> statement-breakpoint
ALTER TABLE `order_flights` ADD `contractSnapshot` text DEFAULT '{}' NOT NULL;