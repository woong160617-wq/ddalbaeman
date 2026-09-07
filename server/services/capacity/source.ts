// All conditions are internal SQL. Aggregate before pagination; unknown parcel weights are never estimated as zero.
export function capacitySource(condition: string) {
  return `WITH base AS (
 SELECT o.id,o.reference,o.merchantName,o.status,o.boxes,o.pickupAt,o.lastMutation,o.deadline,s.flightId,
 COALESCE(r.grossGrams,CAST(ROUND(o.weight*1000) AS INTEGER)) grams,
 CASE WHEN r.id IS NOT NULL THEN r.volumeMm3 WHEN json_array_length(b.measurements)>0 THEN (SELECT CAST(ROUND(SUM(json_extract(j.value,'$.count')*json_extract(j.value,'$.lengthCm')*json_extract(j.value,'$.widthCm')*json_extract(j.value,'$.heightCm')*1000)) AS INTEGER) FROM json_each(b.measurements) j) ELSE NULL END volumeMm3,
 (SELECT COUNT(*) FROM scans sc WHERE sc.orderId=o.id AND sc.stage='receive') receivedBoxes,
 r.documentJson,c.status consolStatus,ci.packingRevision,lr.grossGrams loadWeight,lr.volumeMm3 loadVolume,
 CASE WHEN c.status='loaded' THEN o.boxes ELSE 0 END loadedBoxes,
 CASE WHEN c.status='loaded' OR d.orderId IS NOT NULL OR EXISTS(SELECT 1 FROM measurement_reviews mr WHERE mr.orderId=o.id AND mr.status='pending') THEN 0 ELSE 1 END canMove,
 CASE WHEN r.id IS NOT NULL THEN 'packing' ELSE 'intake' END source
 FROM shipment_flights s JOIN orders o ON o.id=s.orderId LEFT JOIN order_flights b ON b.orderId=o.id
 LEFT JOIN packings p ON p.orderId=o.id LEFT JOIN packing_revisions r ON r.id=p.revision
 LEFT JOIN consol_items ci ON ci.activeKey=o.id LEFT JOIN consols c ON c.id=ci.consolId
 LEFT JOIN packing_revisions lr ON lr.id=ci.packingRevision LEFT JOIN deliveries d ON d.orderId=o.id
 WHERE o.status<>'cancelled' AND ${condition}
 ), usage AS (
 SELECT id,reference,merchantName,status,boxes,grams,volumeMm3,receivedBoxes,loadedBoxes,canMove,source,
 CASE WHEN receivedBoxes=0 THEN 0 WHEN receivedBoxes=boxes THEN grams WHEN documentJson IS NOT NULL THEN (SELECT SUM(json_extract(j.value,'$.grossGrams')) FROM json_each(documentJson,'$.boxes') j WHERE EXISTS(SELECT 1 FROM scans sc WHERE sc.orderId=base.id AND sc.stage='receive' AND sc.parcel=json_extract(j.value,'$.parcel'))) ELSE NULL END receivedGrams,
 CASE WHEN receivedBoxes=0 THEN 0 WHEN receivedBoxes=boxes THEN volumeMm3 WHEN documentJson IS NOT NULL THEN (SELECT SUM(json_extract(j.value,'$.lengthMm')*json_extract(j.value,'$.widthMm')*json_extract(j.value,'$.heightMm')) FROM json_each(documentJson,'$.boxes') j WHERE EXISTS(SELECT 1 FROM scans sc WHERE sc.orderId=base.id AND sc.stage='receive' AND sc.parcel=json_extract(j.value,'$.parcel'))) ELSE NULL END receivedVolume,
 CASE WHEN loadedBoxes>0 THEN loadWeight ELSE 0 END loadedGrams,
 CASE WHEN loadedBoxes>0 THEN loadVolume ELSE 0 END loadedVolume
 FROM base
 ) `;
}
