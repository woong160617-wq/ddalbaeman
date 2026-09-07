import type { Member } from '@/domain/types';
import { admin } from '@/server/auth';
import { database, all, first, id, now, statement } from '@/server/db';
import { ensure } from '@/domain/validation';
export interface MonitorSettings {
  id: string;
  cutoffMinutes: number;
  staleHours: number;
  expiryHours: number;
  lastChecked: string;
  revision: string;
}
export async function settings() {
  await database().batch([
    statement(
      "INSERT OR IGNORE INTO monitor_state(id,revision) VALUES('default',?)",
      id(),
    ),
  ]);
  return (await first<MonitorSettings>(
    "SELECT * FROM monitor_state WHERE id='default'",
  ))!;
}
export async function detect(member: Member, force = false) {
  admin(member);
  const config = await settings(),
    stamp = now();
  if (!force && config.lastChecked > new Date(Date.now() - 60000).toISOString())
    return config;
  const soon = new Date(
      Date.now() + config.cutoffMinutes * 60000,
    ).toISOString(),
    stale = new Date(Date.now() - config.staleHours * 3600000).toISOString(),
    expiry = new Date(Date.now() + config.expiryHours * 3600000).toISOString();
  const rows = await all<{
    id: string;
    kind: string;
    entityId: string;
    reference: string;
    detail: string;
  }>(
    `
 SELECT 'cutoff:'||o.id id,'cutoff' kind,o.id entityId,o.reference,o.deadline||' · '||(o.boxes-o.receivedCount)||'박스 미입고' detail FROM orders o WHERE o.status<>'cancelled' AND o.receivedCount<o.boxes AND o.deadline<=?
 UNION ALL SELECT 'stale:'||o.id,'stale',o.id,o.reference,'마지막 운송 처리 · '||MAX(o.updatedAt,COALESCE(m.occurredAt,''),COALESCE(d.updatedAt,'')) FROM orders o LEFT JOIN shipment_flights s ON s.orderId=o.id LEFT JOIN flight_masters m ON m.flightId=s.flightId LEFT JOIN deliveries d ON d.orderId=o.id WHERE o.status<>'cancelled' AND COALESCE(d.status,'')<>'delivered' AND MAX(o.updatedAt,COALESCE(m.occurredAt,''),COALESCE(d.updatedAt,''))<=?
 UNION ALL SELECT 'packing:'||o.id,'packing',o.id,o.reference,'입고된 화물의 전용 패킹 미등록' FROM orders o WHERE o.receivedCount>0 AND o.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM packings p WHERE p.orderId=o.id)
 UNION ALL SELECT 'rate:'||r.id,'rate',f.id,f.code||' · '||r.currency,'요율 적용 종료 · '||json_extract(r.weightRules,'$.validUntil') FROM flight_rates r JOIN flights f ON f.id=r.flightId WHERE f.status='open' AND f.cutoffAt>? AND json_extract(r.weightRules,'$.validUntil')<=?
 UNION ALL SELECT 'contract:'||c.id,'contract',f.id,f.code||' · '||c.name,'계약 종료 · '||c.validUntil FROM flight_contracts c JOIN flights f ON f.id=c.flightId WHERE c.active=1 AND f.status='open' AND f.cutoffAt>? AND c.validUntil<=?
 `,
    soon,
    stale,
    stamp,
    expiry,
    stamp,
    expiry,
  );
  ensure(
    rows.length <= 10000,
    '감지 대상이 10,000건을 넘었습니다. 운영 조건을 확인하세요.',
    422,
  );
  const rev = id(),
    json = JSON.stringify(rows),
    gate =
      "EXISTS(SELECT 1 FROM monitor_state WHERE id='default' AND revision=?)";
  await database().batch([
    statement(
      "UPDATE monitor_state SET lastChecked=?,revision=? WHERE id='default' AND revision=?",
      stamp,
      rev,
      config.revision,
    ),
    statement(
      `INSERT INTO monitor_events(id,flagId,action,note,actorName,createdAt) SELECT lower(hex(randomblob(16))),json_extract(j.value,'$.id'),'자동 감지',json_extract(j.value,'$.detail'),'시스템',? FROM json_each(?) j LEFT JOIN monitor_flags f ON f.id=json_extract(j.value,'$.id') WHERE (f.id IS NULL OR f.status='resolved') AND ${gate}`,
      stamp,
      json,
      rev,
    ),
    statement(
      `INSERT INTO monitor_events(id,flagId,action,note,actorName,createdAt) SELECT lower(hex(randomblob(16))),f.id,'자동 해결','감지 조건 해소','시스템',? FROM monitor_flags f WHERE f.status<>'resolved' AND f.id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?)) AND ${gate}`,
      stamp,
      json,
      rev,
    ),
    statement(
      `UPDATE monitor_flags SET status='resolved',resolvedAt=?,revision=? WHERE status<>'resolved' AND id NOT IN(SELECT json_extract(value,'$.id') FROM json_each(?)) AND ${gate}`,
      stamp,
      rev,
      json,
      rev,
    ),
    statement(
      `INSERT INTO monitor_flags(id,kind,entityId,reference,detail,status,firstSeen,lastSeen,revision) SELECT json_extract(value,'$.id'),json_extract(value,'$.kind'),json_extract(value,'$.entityId'),json_extract(value,'$.reference'),json_extract(value,'$.detail'),'open',?,?,? FROM json_each(?) WHERE ${gate} ON CONFLICT(id) DO UPDATE SET reference=excluded.reference,detail=excluded.detail,lastSeen=excluded.lastSeen,status=CASE WHEN monitor_flags.status='resolved' THEN 'open' ELSE monitor_flags.status END,resolvedAt=NULL,revision=CASE WHEN monitor_flags.status='resolved' THEN excluded.revision ELSE monitor_flags.revision END`,
      stamp,
      stamp,
      rev,
      json,
      rev,
    ),
  ]);
  return settings();
}
