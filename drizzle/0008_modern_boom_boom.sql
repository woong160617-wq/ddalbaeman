ALTER TABLE `flight_rates` ADD `weightRules` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `order_flights` ADD `weightSnapshot` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `order_flights` ADD `measurements` text DEFAULT '[]' NOT NULL;