CREATE INDEX `idx_customers_updated_id` ON `customers` (`updatedAt`,`id`);--> statement-breakpoint
CREATE INDEX `idx_orders_created_id` ON `orders` (`createdAt`,`id`);
