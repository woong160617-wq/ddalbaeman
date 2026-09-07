import { id, now, statement } from '@/server/db';
// Snapshot one official notice per affected company and event. All commands run inside the triggering D1 batch.
export function noticeStatements(
  flightId: string,
  kind: 'issued' | 'resolved',
  guard: string,
  values: unknown[],
  alertId?: string,
) {
  const generation = id(),
    stamp = now();
  // A resolution reaches every original recipient, including companies whose orders were later cancelled.
  if (kind === 'resolved')
    return [
      statement(
        `INSERT OR IGNORE INTO company_notices(id,number,alertId,merchantId,merchantName,kind,title,body,flightCode,masterNumber,origin,destination,departureAt,timezone,generation,createdAt)
    SELECT lower(hex(randomblob(16))),'NT-'||strftime('%Y%m%d',?)||'-'||upper(hex(randomblob(6))),a.id,n.merchantId,n.merchantName,'resolved','[해결 안내] '||a.title,a.resolution,f.code,COALESCE(m.masterNumber,''),f.origin,f.destination,f.departureAt,f.timezone,?,?
    FROM flight_alerts a JOIN flights f ON f.id=a.flightId LEFT JOIN flight_masters m ON m.flightId=f.id JOIN company_notices n ON n.alertId=a.id AND n.kind='issued'
    WHERE a.flightId=? AND a.status='resolved' AND (${guard}) ${alertId ? 'AND a.id=?' : ''}`,
        stamp,
        generation,
        stamp,
        flightId,
        ...values,
        ...(alertId ? [alertId] : []),
      ),
      statement(
        "INSERT OR IGNORE INTO notice_orders(id,noticeId,orderId,reference,boxes) SELECT lower(hex(randomblob(16))),n.id,o.orderId,o.reference,o.boxes FROM company_notices n JOIN company_notices original ON original.alertId=n.alertId AND original.merchantId=n.merchantId AND original.kind='issued' JOIN notice_orders o ON o.noticeId=original.id WHERE n.generation=?",
        generation,
      ),
    ];
  return [
    statement(
      `INSERT OR IGNORE INTO company_notices(id,number,alertId,merchantId,merchantName,kind,title,body,flightCode,masterNumber,origin,destination,departureAt,timezone,generation,createdAt)
    SELECT lower(hex(randomblob(16))),'NT-'||strftime('%Y%m%d',?)||'-'||upper(hex(randomblob(6))),a.id,p.id,p.name,?,CASE WHEN ?='resolved' THEN '[해결 안내] ' ELSE '[운송 안내] ' END||a.title,CASE WHEN ?='resolved' THEN a.resolution ELSE a.body END,f.code,COALESCE(m.masterNumber,''),f.origin,f.destination,f.departureAt,f.timezone,?,?
    FROM flight_alerts a JOIN flights f ON f.id=a.flightId LEFT JOIN flight_masters m ON m.flightId=f.id JOIN shipment_flights b ON b.flightId=f.id JOIN orders o ON o.id=b.orderId JOIN partners p ON p.id=o.merchantId
    WHERE a.flightId=? AND a.status=? AND o.status!='cancelled' AND (${guard}) ${alertId ? 'AND a.id=?' : ''} GROUP BY a.id,p.id`,
      stamp,
      kind,
      kind,
      kind,
      generation,
      stamp,
      flightId,
      kind === 'issued' ? 'active' : 'resolved',
      ...values,
      ...(alertId ? [alertId] : []),
    ),
    statement(
      "INSERT OR IGNORE INTO notice_orders(id,noticeId,orderId,reference,boxes) SELECT lower(hex(randomblob(16))),n.id,o.id,o.reference,o.boxes FROM company_notices n JOIN flight_alerts a ON a.id=n.alertId JOIN shipment_flights b ON b.flightId=a.flightId JOIN orders o ON o.id=b.orderId AND o.merchantId=n.merchantId WHERE n.generation=? AND o.status!='cancelled'",
      generation,
    ),
  ];
}
