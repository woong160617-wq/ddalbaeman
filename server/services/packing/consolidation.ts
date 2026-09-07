import type { Member, Order } from '@/domain/types';
import type { Flight } from '@/domain/flights';
import type {
  PackingDocument,
  PackingExportSelection,
  PackingExportPreview,
  PackingTotals,
} from '@/domain/packing/types';
import { packingWarnings } from '@/domain/packing/validation';
import { admin } from '@/server/auth';
import { all, first } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
export interface ConsolidationOrder extends Order {
  flightId: string | null;
  flightCode: string;
  revision: string | null;
  packingAt: string | null;
  documentLength: number | null;
  itemCount: number | null;
  grossGrams: number | null;
}
export function parseSelection(
  data: Record<string, unknown>,
): PackingExportSelection {
  const scope = data.scope;
  ensure(
    scope === 'flight' || scope === 'selected',
    '항편 전체 또는 선택 건 취합을 선택하세요.',
  );
  const flightId = text(data.flightId ?? '', '항편', 100, false);
  const raw = data.orderIds ?? [];
  ensure(
    Array.isArray(raw) && raw.every((v) => typeof v === 'string'),
    '오더 목록을 확인하세요.',
  );
  const orderIds = raw as string[];
  ensure(
    orderIds.length <= 100 && new Set(orderIds).size === orderIds.length,
    '오더는 중복 없이 최대 100건 선택하세요.',
  );
  if (scope === 'flight')
    ensure(
      !!flightId && orderIds.length === 0,
      '항편 전체 취합에는 항편을 선택하세요.',
    );
  else ensure(orderIds.length > 0, '취합할 오더를 선택하세요.');
  return {
    scope,
    flightId,
    ...(data.consolId
      ? {
          consolId: uuid(data.consolId),
          consolRevision: text(data.consolRevision, '콘솔 버전'),
        }
      : {}),
    orderIds: orderIds.slice().sort((a, b) => a.localeCompare(b)),
  };
}
export async function consolidation(
  member: Member,
  selection: PackingExportSelection,
) {
  admin(member);
  if (selection.consolId) {
    const c = await first<{
      flightId: string;
      revision: string;
      status: string;
    }>(
      'SELECT flightId,revision,status FROM consols WHERE id=?',
      selection.consolId,
    );
    ensure(
      c &&
        c.revision === selection.consolRevision &&
        c.status !== 'void' &&
        c.flightId === selection.flightId &&
        selection.scope === 'selected',
      '콘솔 편성이 변경되었습니다. 콘솔 상세에서 다시 취합하세요.',
      409,
    );
    const members = await all<{ orderId: string }>(
      'SELECT orderId FROM consol_items WHERE consolId=? AND activeKey IS NOT NULL ORDER BY orderId',
      selection.consolId,
    );
    ensure(
      members.length === selection.orderIds.length &&
        members.every((i) => selection.orderIds.includes(i.orderId)),
      '현재 콘솔의 모든 하우스를 선택하세요.',
      409,
    );
  }
  const orders = await all<ConsolidationOrder>(
    `SELECT o.*,b.flightId,COALESCE(f.code,'') flightCode,p.revision,p.updatedAt packingAt,length(r.documentJson) documentLength,r.itemCount,r.grossGrams FROM orders o LEFT JOIN shipment_flights b ON b.orderId=o.id LEFT JOIN flights f ON f.id=b.flightId LEFT JOIN packings p ON p.orderId=o.id LEFT JOIN packing_revisions r ON r.id=p.revision WHERE ${selection.scope === 'flight' ? "b.flightId=? AND o.status<>'cancelled'" : 'o.id IN (SELECT value FROM json_each(?))'} ORDER BY o.reference LIMIT 101`,
    selection.scope === 'flight'
      ? selection.flightId
      : JSON.stringify(selection.orderIds),
  );
  ensure(orders.length > 0, '취합할 발송건이 없습니다.', 409);
  ensure(
    orders.length <= 100,
    '항편 물량이 100건을 넘습니다. 오더를 나눠 선택해서 취합하세요.',
    409,
  );
  if (selection.scope === 'selected')
    ensure(
      orders.length === selection.orderIds.length,
      '일부 오더를 찾을 수 없습니다. 다시 선택하세요.',
      409,
    );
  ensure(
    orders.every((o) => o.status !== 'cancelled'),
    '취소된 오더는 취합할 수 없습니다.',
    409,
  );
  const flightIds = new Set(orders.map((o) => o.flightId || ''));
  ensure(
    flightIds.size === 1,
    '서로 다른 항편의 물량은 각각 취합하세요. 미지정 항편도 따로 선택해 주세요.',
    409,
  );
  const fid = orders[0].flightId || '';
  ensure(
    !selection.flightId || selection.flightId === fid,
    '선택한 항편과 오더가 일치하지 않습니다.',
    409,
  );
  const flight = fid
    ? await first<Flight>('SELECT * FROM flights WHERE id=?', fid)
    : null;
  const master = fid
    ? await first<{ masterNumber: string }>(
        'SELECT masterNumber FROM flight_masters WHERE flightId=?',
        fid,
      )
    : null;
  const normalized = { ...selection, flightId: fid };
  const limits: string[] = [],
    totalRows = orders.reduce((n, o) => n + (o.itemCount || 0) + o.boxes, 0),
    totalBytes = orders.reduce((n, o) => n + (o.documentLength || 0), 0);
  if (totalRows > 2000)
    limits.push(
      '박스와 품목 합계가 2,000행을 넘습니다. 오더를 나눠서 취합하세요.',
    );
  if (totalBytes > 2000000)
    limits.push('패킹 설명의 합계가 너무 큽니다. 오더를 나눠서 취합하세요.');
  const documents = new Map<string, PackingDocument>();
  const totals: PackingTotals = {
    boxCount: 0,
    itemCount: 0,
    grossGrams: 0,
    netGrams: 0,
    volumeMm3: 0,
    units: {},
  };
  const warnings: string[] = [],
    missing = orders.filter((o) => !o.revision).map((o) => o.reference);
  if (!master)
    warnings.push(
      '마스터 번호가 아직 등록되지 않았습니다. 취합 파일에 미등록으로 표시됩니다.',
    );
  if (flight?.status === 'cancelled')
    warnings.push('운항 취소 항편입니다. 전달 전 대체 일정을 확인하세요.');
  if (!limits.length) {
    // Fetch immutable revisions only after the size check, bounding Worker memory
    // even when many individually valid large workbooks are selected together.
    const sourceRows = await all<{ id: string; documentJson: string }>(
      'SELECT id,documentJson FROM packing_revisions WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(orders.map((o) => o.revision).filter(Boolean)),
    );
    const source = new Map(sourceRows.map((r) => [r.id, r.documentJson]));
    for (const order of orders) {
      if (!order.revision) continue;
      const documentJson = source.get(order.revision);
      ensure(
        documentJson,
        '패킹 원본을 찾을 수 없습니다. 다시 확인하세요.',
        409,
      );
      const doc = JSON.parse(documentJson) as PackingDocument;
      documents.set(order.id, doc);
      totals.boxCount += doc.boxes.length;
      totals.itemCount += doc.items.length;
      for (const b of doc.boxes) {
        totals.grossGrams += b.grossGrams;
        totals.netGrams += b.netGrams;
        totals.volumeMm3 += b.lengthMm * b.widthMm * b.heightMm;
      }
      for (const i of doc.items)
        totals.units[i.unit] = (totals.units[i.unit] || 0) + i.quantityMilli;
      for (const w of packingWarnings(doc, order.weight))
        warnings.push(`${order.reference}: ${w}`);
    }
  }
  const preview: PackingExportPreview = {
    selection: normalized,
    rows: orders.map((o) => ({
      id: o.id,
      reference: o.reference,
      merchantId: o.merchantId,
      merchantName: o.merchantName,
      customerName: o.customerName,
      boxes: o.boxes,
      weight: o.weight,
      status: o.status,
      flightId: o.flightId,
      flightCode: o.flightCode,
      revision: o.revision,
      updatedAt: o.packingAt,
      grossGrams: o.grossGrams,
      itemCount: o.itemCount,
      lastMutation: o.lastMutation,
    })),
    flightRevision: flight?.revision || '',
    masterNumber: master?.masterNumber || '',
    missing,
    warnings,
    totals,
    canExport: !missing.length && !limits.length,
    limits,
  };
  return { preview, orders, documents, flight };
}
