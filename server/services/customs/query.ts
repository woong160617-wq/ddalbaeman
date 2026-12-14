import type { Member, Order } from '@/domain/types';
import type { PackingDocument } from '@/domain/packing/types';
import type {
  CustomsDraft,
  CustomsRecord,
  CustomsSnapshot,
} from '@/domain/customs/types';
import { newCustomsInput } from '@/domain/customs/validation';
import { all, first } from '@/server/db';
import { ensure, uuid, number, text } from '@/domain/validation';
import { packingOrder, canEditPacking } from '../packing/access';
import { currentPacking } from '../packing/queries';
export interface StoredCustomsDraft {
  orderId: string;
  packingId: string;
  revision: string;
  payload: string;
  updatedBy: string;
  updatedName: string;
  updatedAt: string;
}
export async function customsDraft(m: Member, key: string) {
  uuid(key);
  const order = await packingOrder(m, key),
    packing = await currentPacking(key),
    saved = await first<StoredCustomsDraft>(
      'SELECT * FROM customs_drafts WHERE orderId=?',
      key,
    ),
    document = packing
      ? (JSON.parse(packing.documentJson) as PackingDocument)
      : null,
    draft: CustomsDraft | null = saved
      ? {
          orderId: key,
          packingId: saved.packingId,
          revision: saved.revision,
          input: JSON.parse(saved.payload),
          updatedName: saved.updatedName,
          updatedAt: saved.updatedAt,
        }
      : null;
  return {
    order: {
      id: order.id,
      reference: order.reference,
      merchantName: order.merchantName,
      customerName: order.customerName,
    },
    intake: await first<{ lane: string; stale: number; stamp: string }>(
      `SELECT lane,stale,${intakeStamp} stamp FROM customs_intake v WHERE orderId=?`,
      key,
    ),
    pickedCount: order.pickedCount,
    boxes: order.boxes,
    packingId: packing?.id || '',
    packing: document,
    draft,
    defaults: document ? newCustomsInput(order, document) : null,
    canEdit: await canEditPacking(m, key),
    history: await all<CustomsRecord>(
      'SELECT id,orderId,merchantId,invoiceNo,packingId,draftRevision,currency,total,createdAt,createdName FROM customs_documents WHERE orderId=? ORDER BY createdAt DESC,id LIMIT 30',
      key,
    ),
  };
}
export async function customsDocument(m: Member, key: string) {
  uuid(key);
  const r = await first<CustomsRecord & { snapshot: string }>(
    'SELECT * FROM customs_documents WHERE id=?',
    key,
  );
  ensure(r, '발행 송장을 찾을 수 없습니다.', 404);
  await packingOrder(m, r.orderId);
  return {
    record: {
      id: r.id,
      orderId: r.orderId,
      merchantId: r.merchantId,
      invoiceNo: r.invoiceNo,
      packingId: r.packingId,
      draftRevision: r.draftRevision,
      currency: r.currency,
      total: r.total,
      createdAt: r.createdAt,
      createdName: r.createdName,
    },
    document: JSON.parse(r.snapshot) as CustomsSnapshot,
  };
}
export const intakeStamp =
  "v.packingId||':'||v.lastMutation||':'||v.savedRevision||':'||v.flightId||':'||v.flightRevision||':'||v.masterRevision";
export async function listCustoms(m: Member, p: URLSearchParams) {
  ensure(
    m.role !== 'driver',
    '상업송장은 업주와 관리자만 조회할 수 있습니다.',
    403,
  );
  ensure(m.role === 'admin' || !!m.partnerId, '정산 거래처를 확인하세요.', 403);
  const page = number(Number(p.get('page') || 0), '페이지', 0, 100000, true),
    merchant = m.role === 'admin' ? p.get('merchantId') : m.partnerId,
    q = text(p.get('q') || '', '검색어', 100, false),
    where =
      (p.get('ready') === '1'
        ? 'EXISTS (SELECT 1 FROM customs_intake a WHERE a.orderId=o.id) AND '
        : '') +
      "(o.status<>'cancelled' OR EXISTS(SELECT 1 FROM customs_documents c WHERE c.orderId=o.id)) AND (?='' OR o.merchantId=?) AND (instr(o.reference,?)>0 OR instr(o.merchantName,?)>0 OR instr(o.customerName,?)>0 OR EXISTS(SELECT 1 FROM shipment_flights fs JOIN flight_masters fm ON fm.flightId=fs.flightId WHERE fs.orderId=o.id AND instr(fm.masterNumber,?)>0))",
    values = [merchant || '', merchant || '', q, q, q, q];
  return {
    rows: await all<
      Pick<Order, 'id' | 'reference' | 'merchantName' | 'customerName'> & {
        packingId: string;
        documents: number;
      }
    >(
      `SELECT o.id,o.reference,o.merchantName,o.customerName,o.status,o.pickedCount,o.boxes, coalesce(p.revision,'') packingId, (SELECT count(*) FROM customs_documents c WHERE c.orderId=o.id) documents, v.stale,v.master,${intakeStamp} stamp, CASE WHEN json_valid(r.documentJson) THEN CASE WHEN json_extract(r.documentJson,'$.localVendor') THEN 'local' ELSE json_extract(r.documentJson,'$.trade.from')||'-'||json_extract(r.documentJson,'$.trade.to') END END lane FROM (SELECT o.* FROM orders o WHERE ${where} ORDER BY o.createdAt DESC,o.id LIMIT 30 OFFSET ?) o LEFT JOIN packings p ON p.orderId=o.id LEFT JOIN packing_revisions r ON r.id=p.revision LEFT JOIN customs_intake v ON v.orderId=o.id ORDER BY o.createdAt DESC,o.id`,
      ...values,
      page * 30,
    ),
    total:
      (
        await first<{ n: number }>(
          `SELECT count(*) n FROM orders o WHERE ${where}`,
          ...values,
        )
      )?.n || 0,
  };
}
