CREATE TABLE `shared_spaces` (
	`id` text PRIMARY KEY NOT NULL,
	`ownerId` text NOT NULL,
	`name` text NOT NULL,
	`area` text NOT NULL,
	`address` text NOT NULL,
	`phone` text NOT NULL,
	`kind` text NOT NULL,
	`timezone` text NOT NULL,
	`opens` text NOT NULL,
	`closes` text NOT NULL,
	`capacity` integer NOT NULL,
	`status` text NOT NULL,
	`accepting` integer DEFAULT 0 NOT NULL,
	`reviewNote` text DEFAULT '' NOT NULL,
	`reviewedBy` text,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_shared_owner` ON `shared_spaces` (`ownerId`);--> statement-breakpoint
CREATE INDEX `idx_space_status` ON `shared_spaces` (`status`,`createdAt`);--> statement-breakpoint
CREATE TABLE `space_reservations` (
	`orderId` text PRIMARY KEY NOT NULL,
	`spaceId` text NOT NULL,
	`boxes` integer NOT NULL,
	`releasedAt` text,
	`releasedBy` text,
	FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`spaceId`) REFERENCES `shared_spaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_reserved_space` ON `space_reservations` (`spaceId`,`releasedAt`);--> statement-breakpoint
ALTER TABLE `orders` ADD `assignedAt` text;--> statement-breakpoint
CREATE INDEX `idx_orders_driver_day` ON `orders` (`driverId`,`assignedAt`);--> statement-breakpoint
ALTER TABLE `partners` ADD `dailyLimit` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Every insert path, including bulk orders, reserves physical space in the same transaction.
CREATE TRIGGER shared_reserve AFTER INSERT ON orders
WHEN EXISTS (SELECT 1 FROM shared_spaces WHERE id=NEW.hubId)
BEGIN
 SELECT RAISE(ABORT,'SPACE_PAUSED') WHERE NOT EXISTS (
   SELECT 1 FROM shared_spaces WHERE id=NEW.hubId AND status='approved' AND accepting=1);
 SELECT RAISE(ABORT,'SPACE_HOURS') WHERE NOT EXISTS (
   SELECT 1 FROM shared_spaces WHERE id=NEW.hubId AND
   strftime('%H:%M',NEW.deadline,CASE timezone WHEN 'Asia/Shanghai' THEN '+8 hours' ELSE '+9 hours' END) BETWEEN opens AND closes);
 SELECT RAISE(ABORT,'SPACE_FULL') WHERE NEW.boxes + COALESCE((
   SELECT SUM(boxes) FROM space_reservations WHERE spaceId=NEW.hubId AND releasedAt IS NULL),0)
   > (SELECT capacity FROM shared_spaces WHERE id=NEW.hubId);
 INSERT INTO space_reservations(orderId,spaceId,boxes) VALUES(NEW.id,NEW.hubId,NEW.boxes);
END;
--> statement-breakpoint
CREATE TRIGGER shared_deadline BEFORE UPDATE OF deadline ON orders
WHEN EXISTS (SELECT 1 FROM shared_spaces WHERE id=NEW.hubId AND
 strftime('%H:%M',NEW.deadline,CASE timezone WHEN 'Asia/Shanghai' THEN '+8 hours' ELSE '+9 hours' END) NOT BETWEEN opens AND closes)
BEGIN SELECT RAISE(ABORT,'SPACE_HOURS'); END;
--> statement-breakpoint
CREATE TRIGGER shared_cancel AFTER UPDATE OF status ON orders
WHEN NEW.status='cancelled' AND OLD.status<>'cancelled'
BEGIN
 UPDATE space_reservations SET releasedAt=NEW.updatedAt,releasedBy='cancelled'
 WHERE orderId=NEW.id AND releasedAt IS NULL;
END;
--> statement-breakpoint
-- Include unfinished work carried over from yesterday. A completed job still counts on its assigned day.
CREATE TRIGGER shared_daily_limit BEFORE UPDATE OF driverId ON orders
WHEN NEW.driverId IS NOT NULL AND OLD.driverId IS NOT NEW.driverId
AND EXISTS (SELECT 1 FROM partners p JOIN hubs h ON h.id=p.hubId
 WHERE p.id=NEW.driverId AND p.dailyLimit>0 AND p.dailyLimit<=(
 SELECT COUNT(*) FROM orders o WHERE o.driverId=p.id AND o.id<>NEW.id AND o.status<>'cancelled'
 AND (o.status<>'received' OR o.assignedAt>=strftime('%Y-%m-%dT%H:%M:%fZ',NEW.assignedAt,
 CASE h.timezone WHEN 'Asia/Shanghai' THEN '+8 hours' ELSE '+9 hours' END,
 'start of day',CASE h.timezone WHEN 'Asia/Shanghai' THEN '-8 hours' ELSE '-9 hours' END))))
BEGIN SELECT RAISE(ABORT,'DRIVER_DAILY_LIMIT'); END;
