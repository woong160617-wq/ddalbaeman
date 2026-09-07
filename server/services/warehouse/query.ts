import type { Member } from '@/domain/types';
import type {
  WarehouseBin,
  Stocktake,
  StocktakeItem,
  InventoryRow,
} from '@/domain/warehouse';
import { all, first } from '@/server/db';
import { ensure, uuid } from '@/domain/validation';
import { warehouseAccess } from './access';
export async function warehouseOverview(m: Member, p: URLSearchParams) {
  warehouseAccess(m);
  const page = Number(p.get('page') || 0),
    countPage = Number(p.get('countPage') || 0),
    q = (p.get('q') || '').trim();
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 100000 && Number.isInteger(countPage) && countPage>=0 && countPage<=100000 && q.length <= 100,
    '조회 조건을 확인하세요.',
  );
  const hub = p.get('hubId') || '',
    bin = p.get('binId') || '',
    waiting = p.get('waiting') === '1';
  const where =
    "p.binId IS NOT NULL AND (?='' OR b.hubId=?) AND (?='' OR b.id=?) AND instr(upper(o.reference||' '||o.merchantName),upper(?))>0" +
    (waiting
      ? " AND coalesce(f.status,'')<>'departed' AND NOT EXISTS(SELECT 1 FROM receipt_items ri WHERE ri.orderId=o.id AND ri.parcel=p.parcel)"
      : '');
  const join =
    'FROM warehouse_positions p JOIN warehouse_bins b ON b.id=p.binId JOIN orders o ON o.id=p.orderId LEFT JOIN shipment_flights sf ON sf.orderId=o.id LEFT JOIN flights f ON f.id=sf.flightId';
  const values = [hub, hub, bin, bin, q];
  const [bins, rows, total, counts] = await Promise.all([
    all<WarehouseBin>(
      "SELECT b.*,(SELECT count(*) FROM warehouse_positions p WHERE p.binId=b.id) boxes,(SELECT id FROM warehouse_stocktakes c WHERE c.activeKey=b.id) openCount FROM warehouse_bins b WHERE (?='' OR b.hubId=?) ORDER BY b.active DESC,b.code LIMIT 500",
      hub,
      hub,
    ),
    all<InventoryRow>(
      `SELECT p.*,o.reference,o.merchantName,b.code binCode,f.code flightCode,f.status flightStatus,EXISTS(SELECT 1 FROM receipt_items ri WHERE ri.orderId=o.id AND ri.parcel=p.parcel) delivered ${join} WHERE ${where} ORDER BY p.placedAt,p.id LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    first<{ n: number }>(`SELECT count(*) n ${join} WHERE ${where}`, ...values),
    all<Stocktake>(
      `SELECT c.*,b.code binCode,(SELECT count(*) FROM warehouse_stocktake_items i WHERE i.stocktakeId=c.id AND expected=1) expected,(SELECT count(*) FROM warehouse_stocktake_items i WHERE i.stocktakeId=c.id AND seen=1) seen,(SELECT count(*) FROM warehouse_stocktake_items i WHERE i.stocktakeId=c.id AND expected=1 AND seen=0) missing,(SELECT count(*) FROM warehouse_stocktake_items i WHERE i.stocktakeId=c.id AND expected=0 AND seen=1) unexpected FROM warehouse_stocktakes c JOIN warehouse_bins b ON b.id=c.binId WHERE (?='' OR b.hubId=?) ORDER BY CASE c.status WHEN 'open' THEN 0 ELSE 1 END,c.createdAt DESC,c.id LIMIT 30 OFFSET ?`,
      hub,
      hub,
      countPage*30,
    ),
  ]);
  return { bins, rows, total: total?.n || 0, page, pageSize: 50, counts };
}
export async function stocktakeDetail(m: Member, key: string) {
  warehouseAccess(m);
  uuid(key);
  const count = await first<Stocktake>(
    'SELECT c.*,b.code binCode FROM warehouse_stocktakes c JOIN warehouse_bins b ON b.id=c.binId WHERE c.id=?',
    key,
  );
  ensure(count, '실사를 찾을 수 없습니다.', 404);
  const rows = await all<StocktakeItem>(
    'SELECT * FROM warehouse_stocktake_items WHERE stocktakeId=? ORDER BY expected DESC,seen,reference,parcel LIMIT 5000',
    key,
  );
  return {
    count,
    rows,
    summary: {
      expected: rows.filter((r) => r.expected).length,
      seen: rows.filter((r) => r.seen).length,
      missing: rows.filter((r) => r.expected && !r.seen).length,
      unexpected: rows.filter((r) => !r.expected && r.seen).length,
    },
  };
}
