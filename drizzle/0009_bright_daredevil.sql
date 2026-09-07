ALTER TABLE `flight_rates` ADD `tariffRules` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `order_flights` ADD `tariffSnapshot` text DEFAULT '{}' NOT NULL;