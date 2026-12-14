CREATE TABLE `trip_locations` (
	`orderId` text PRIMARY KEY NOT NULL,
	`actorId` text NOT NULL,
	`driverId` text NOT NULL,
	`session` text NOT NULL,
	`expires` integer NOT NULL,
	`measured` integer NOT NULL,
	`lat` real,
	`lon` real,
	`accuracy` integer,
	FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_trip_expiry` ON `trip_locations` (`expires`);
--> statement-breakpoint
CREATE TRIGGER trip_release AFTER UPDATE OF status, driverId, receivedCount ON orders
BEGIN
 DELETE FROM trip_locations WHERE orderId=NEW.id AND (
 NEW.status NOT IN ('assigned','picked_up') OR NEW.driverId IS NOT driverId OR NOT EXISTS (
 SELECT 1 FROM scans s WHERE s.orderId=NEW.id AND s.stage='pickup' AND s.actorId=trip_locations.actorId
 AND NOT EXISTS (SELECT 1 FROM scans r WHERE r.orderId=NEW.id AND r.parcel=s.parcel AND r.stage='receive')
 ));
END;
--> statement-breakpoint
-- A live, revision-bound draft. Both upload-first and pickup-first populate it.
CREATE VIEW customs_intake AS
SELECT o.id AS orderId, o.lastMutation, p.revision AS packingId,
       COALESCE(d.revision,'') AS savedRevision,
       CASE WHEN d.packingId IS NOT NULL AND d.packingId<>p.revision THEN 1 ELSE 0 END AS stale,
       json_extract(r.documentJson,'$.trade.from')||'-'||json_extract(r.documentJson,'$.trade.to') AS lane,
       COALESCE(f.id,'') AS flightId,COALESCE(f.revision,'') AS flightRevision,COALESCE(b.revision,'') AS masterRevision,
       COALESCE(b.masterNumber,'') AS master,COALESCE(f.code,'') AS flight,
       COALESCE(f.origin,'') AS departure,COALESCE(f.destination,'') AS arrival,
       COALESCE(f.departureAt,'') AS departureAt
FROM orders o JOIN packings p ON p.orderId=o.id
JOIN packing_revisions r ON r.orderId=o.id AND r.id=p.revision
LEFT JOIN customs_drafts d ON d.orderId=o.id
LEFT JOIN shipment_flights s ON s.orderId=o.id
LEFT JOIN flights f ON f.id=s.flightId LEFT JOIN flight_masters b ON b.flightId=f.id
WHERE o.status IN ('picked_up','arrived','received') AND o.pickedCount=o.boxes
AND o.boxes=r.boxCount AND o.boxes>0 AND json_valid(r.documentJson)
AND json_extract(r.documentJson,'$.trade.from') IS NOT NULL
AND (SELECT count(DISTINCT parcel) FROM scans WHERE orderId=o.id AND stage='pickup' AND parcel BETWEEN 1 AND o.boxes)=o.boxes;
