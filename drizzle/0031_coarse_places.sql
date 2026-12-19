ALTER TABLE `hubs` ADD `lat` real;--> statement-breakpoint
ALTER TABLE `hubs` ADD `lon` real;--> statement-breakpoint
ALTER TABLE `orders` ADD `pickupArea` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `pickupLat` real;--> statement-breakpoint
ALTER TABLE `orders` ADD `pickupLon` real;--> statement-breakpoint
ALTER TABLE `partners` ADD `area` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `partners` ADD `lat` real;--> statement-breakpoint
ALTER TABLE `partners` ADD `lon` real;