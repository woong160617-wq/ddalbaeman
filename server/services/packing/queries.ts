import type { Member } from '@/domain/types';
import type {
  PackingDetail,
  PackingDocument,
  PackingRevision,
  PackingRow,
} from '@/domain/packing/types';
import { packingWarnings } from '@/domain/packing/validation';
import { ensure } from '@/domain/validation';
import { all, first } from '@/server/db';
import { canEditPacking, packingOrder } from './access';
export type StoredPackingRevision = Omit<PackingRevision, 'units'> & {
  unitsJson: string;
  documentJson: string;
  sourceKey: string;
  sourceHash: string;
};
type PackingMetadata = Omit<
  StoredPackingRevision,
  'documentJson' | 'sourceKey' | 'sourceHash'
>;
export function publicRevision(row: PackingMetadata): PackingRevision {
  return {
    id: row.id,
    orderId: row.orderId,
    sourceName: row.sourceName,
    sourceSize: row.sourceSize,
    createdAt: row.createdAt,
    actorName: row.actorName,
    reason: row.reason,
    boxCount: row.boxCount,
    itemCount: row.itemCount,
    grossGrams: row.grossGrams,
    netGrams: row.netGrams,
    volumeMm3: row.volumeMm3,
    units: JSON.parse(row.unitsJson),
  };
}
export async function currentPacking(orderId: string) {
  return first<StoredPackingRevision>(
    'SELECT r.* FROM packings p JOIN packing_revisions r ON r.id=p.revision WHERE p.orderId=?',
    orderId,
  );
}
// Only the current revision and box weights are needed for the handover summary.
export async function handoverPacking(orderId: string) {
  const row = await first<{
    orderId: string;
    boxes: string;
    grossGrams: number;
  }>(
    `SELECT CASE WHEN json_valid(r.documentJson) THEN json_extract(r.documentJson,'$.orderId') END orderId,
      CASE WHEN json_valid(r.documentJson) THEN r.documentJson -> '$.boxes' END boxes, r.grossGrams
     FROM packings p LEFT JOIN packing_revisions r ON r.id=p.revision AND r.orderId=p.orderId
     WHERE p.orderId=?`,
    orderId,
  );
  return row
    ? {
        orderId: row.orderId,
        boxes: JSON.parse(row.boxes ?? 'null'),
        grossGrams: row.grossGrams,
      }
    : null;
}
export async function packingDetail(
  member: Member,
  orderId: string,
): Promise<PackingDetail> {
  const order = await packingOrder(member, orderId),
    [current, history, canEdit] = await Promise.all([
      currentPacking(orderId),
      all<PackingMetadata>(
        'SELECT id,orderId,sourceName,sourceSize,createdAt,actorName,reason,boxCount,itemCount,grossGrams,netGrams,volumeMm3,unitsJson FROM packing_revisions WHERE orderId=? ORDER BY createdAt DESC,id DESC LIMIT 20',
        orderId,
      ),
      canEditPacking(member, orderId),
    ]);
  const document = current
    ? (JSON.parse(current.documentJson) as PackingDocument)
    : null;
  return {
    current: current ? publicRevision(current) : null,
    document,
    history: history.map(publicRevision),
    canEdit,
    warnings: document ? packingWarnings(document, order.weight) : [],
  };
}
export async function listPacking(member: Member, params: URLSearchParams) {
  ensure(
    member.role !== 'driver',
    '업주와 관리자만 패킹 목록을 확인할 수 있습니다.',
    403,
  );
  const page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const conditions = ["o.status<>'cancelled'"],
    values: unknown[] = [];
  if (member.role === 'merchant') {
    conditions.push('o.merchantId=?');
    values.push(member.partnerId);
  } else if (params.get('merchantId')) {
    conditions.push('o.merchantId=?');
    values.push(params.get('merchantId'));
  }
  if (params.get('flightId')) {
    conditions.push('b.flightId=?');
    values.push(params.get('flightId'));
  }
  if (params.get('status') === 'missing') conditions.push('p.revision IS NULL');
  if (params.get('status') === 'ready')
    conditions.push('p.revision IS NOT NULL');
  const q = (params.get('q') || '').trim();
  ensure(q.length <= 100, '검색어는 100자까지 입력하세요.');
  if (q) {
    conditions.push(
      '(instr(o.reference,?)>0 OR instr(o.merchantName,?)>0 OR instr(o.customerName,?)>0 OR instr(f.code,?)>0)',
    );
    values.push(q, q, q, q);
  }
  const join =
      'FROM orders o LEFT JOIN shipment_flights b ON b.orderId=o.id LEFT JOIN flights f ON f.id=b.flightId LEFT JOIN packings p ON p.orderId=o.id LEFT JOIN packing_revisions r ON r.id=p.revision',
    where = conditions.join(' AND ');
  const [orders, count] = await Promise.all([
    all<PackingRow>(
      `SELECT o.id,o.reference,o.merchantId,o.merchantName,o.customerName,o.boxes,o.weight,o.status,b.flightId,COALESCE(f.code,'') flightCode,p.revision,p.updatedAt,r.grossGrams,r.itemCount ${join} WHERE ${where} ORDER BY o.createdAt DESC,o.id LIMIT 30 OFFSET ?`,
      ...values,
      page * 30,
    ),
    first<{ n: number }>(`SELECT COUNT(*) n ${join} WHERE ${where}`, ...values),
  ]);
  return { orders, total: count?.n || 0 };
}
