import type { Member } from '@/domain/types';
import type { PackingDocument } from '@/domain/packing/types';
import type { CustomsSnapshot, CustomsInput } from '@/domain/customs/types';
import { customsInput, issueCustoms } from '@/domain/customs/validation';
import { packingTotals } from '@/domain/packing/validation';
import { ensure, text, uuid } from '@/domain/validation';
import { database, first, statement, id, now } from '@/server/db';
import { packingOrder, editableGuard } from '../packing/access';
import { currentPacking } from '../packing/queries';
import { digest } from '../packing/files';
import type { StoredCustomsDraft } from './query';
export async function saveCustoms(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  uuid(key);
  const order = await packingOrder(m, key),
    packing = await currentPacking(key);
  ensure(packing, '먼저 전용 패킹을 저장하세요.', 409);
  ensure(
    d.packingId === packing.id,
    '패킹이 변경되었습니다. 최신 패킹으로 다시 작성하세요.',
    409,
  );
  const input = customsInput(d.input, JSON.parse(packing.documentJson)),
    payload = JSON.stringify(input),
    revision = uuid(d.requestId),
    expected = text(d.revision || '', '송장 초안 버전', 50, false),
    prior = await first<StoredCustomsDraft>(
      'SELECT * FROM customs_drafts WHERE orderId=?',
      key,
    );
  if (prior?.revision === revision) {
    ensure(
      prior.payload === payload && prior.packingId === packing.id,
      '다른 초안 내용에 사용한 요청 번호입니다.',
      409,
    );
    return { id: revision };
  }
  const result = await statement(
    `INSERT INTO customs_drafts(orderId,packingId,revision,payload,updatedBy,updatedName,updatedAt) SELECT ?,?,?,?,?,?,? WHERE coalesce((SELECT revision FROM customs_drafts WHERE orderId=?),'')=? AND EXISTS(SELECT 1 FROM packings WHERE orderId=? AND revision=?) AND EXISTS(SELECT 1 FROM orders o WHERE o.id=? AND o.lastMutation=? AND ${editableGuard(m.role)}) ON CONFLICT(orderId) DO UPDATE SET packingId=excluded.packingId,revision=excluded.revision,payload=excluded.payload,updatedBy=excluded.updatedBy,updatedName=excluded.updatedName,updatedAt=excluded.updatedAt`,
    key,
    packing.id,
    revision,
    payload,
    m.id,
    m.name,
    now(),
    key,
    expected,
    key,
    packing.id,
    key,
    order.lastMutation,
  ).run();
  ensure(
    result.meta.changes === 1,
    '초안·패킹 또는 오더 상태가 변경되었습니다. 다시 확인하세요.',
    409,
  );
  return { id: revision };
}
export async function issueCustomsDocument(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  uuid(key);
  const order = await packingOrder(m, key),
    requestId = uuid(d.requestId),
    expected = uuid(d.revision),
    prior = await first<{ orderId: string; draftRevision: string }>(
      'SELECT orderId,draftRevision FROM customs_documents WHERE id=?',
      requestId,
    );
  if (prior) {
    ensure(
      prior.orderId === key && prior.draftRevision === expected,
      '다른 송장 발행에 사용한 요청 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  const draft = await first<StoredCustomsDraft>(
      'SELECT * FROM customs_drafts WHERE orderId=?',
      key,
    ),
    packing = await currentPacking(key);
  ensure(
    draft &&
      packing &&
      draft.revision === expected &&
      draft.packingId === packing.id,
    '초안 또는 패킹이 변경되었습니다. 저장한 최신 내용을 다시 확인하세요.',
    409,
  );
  const input: CustomsInput = JSON.parse(draft.payload),
    document: PackingDocument = JSON.parse(packing.documentJson),
    calculation = issueCustoms(input, document),
    flight = await first<
      NonNullable<CustomsSnapshot['flight']> & {
        revision: string;
        masterRevision: string;
      }
    >(
      "SELECT f.id,f.code,f.origin,f.destination,f.departureAt,f.timezone,f.revision,coalesce(m.masterNumber,'') masterNumber,coalesce(m.revision,'') masterRevision FROM shipment_flights s JOIN flights f ON f.id=s.flightId LEFT JOIN flight_masters m ON m.flightId=f.id WHERE s.orderId=?",
      key,
    ),
    sourceHash = await digest(
      JSON.stringify({
        packing: packing.id,
        payload: draft.payload,
        orderRevision: order.lastMutation,
        flight,
      }),
    ),
    same = await first<{ id: string }>(
      'SELECT id FROM customs_documents WHERE orderId=? AND sourceHash=?',
      key,
      sourceHash,
    );
  if (same) return { id: same.id };
  const stamp = now(),
    snapshot: CustomsSnapshot = {
      version: 'DBM-CUSTOMS-1',
      documentId: requestId,
      orderId: key,
      reference: order.reference,
      merchantId: order.merchantId,
      packingId: packing.id,
      input,
      packing: document,
      totals: packingTotals(document),
      ...calculation,
      flight: flight
        ? {
            id: flight.id,
            code: flight.code,
            origin: flight.origin,
            destination: flight.destination,
            departureAt: flight.departureAt,
            timezone: flight.timezone,
            masterNumber: flight.masterNumber,
          }
        : null,
      createdAt: stamp,
      createdName: m.name,
    },
    encoded = JSON.stringify(snapshot);
  ensure(encoded.length <= 600000, '송장 내용이 너무 큽니다.', 413);
  const result = await database().batch([
    statement(
      `INSERT INTO customs_documents(id,orderId,merchantId,invoiceNo,packingId,draftRevision,sourceHash,snapshot,currency,total,createdBy,createdName,createdAt) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM customs_drafts WHERE orderId=? AND revision=?) AND EXISTS(SELECT 1 FROM packings WHERE orderId=? AND revision=?) AND EXISTS(SELECT 1 FROM orders o WHERE o.id=? AND o.lastMutation=? AND ${editableGuard(m.role)}) AND ${flight ? "EXISTS(SELECT 1 FROM shipment_flights s JOIN flights f ON f.id=s.flightId LEFT JOIN flight_masters m ON m.flightId=f.id WHERE s.orderId=? AND f.id=? AND f.revision=? AND coalesce(m.revision,'')=?)" : 'NOT EXISTS(SELECT 1 FROM shipment_flights WHERE orderId=?)'} ON CONFLICT(orderId,sourceHash) DO NOTHING`,
      requestId,
      key,
      order.merchantId,
      input.invoiceNo,
      packing.id,
      expected,
      sourceHash,
      encoded,
      input.currency,
      calculation.total,
      m.id,
      m.name,
      stamp,
      key,
      expected,
      key,
      packing.id,
      key,
      order.lastMutation,
      ...(flight
        ? [key, flight.id, flight.revision, flight.masterRevision]
        : [key]),
    ),
    statement(
      'INSERT INTO events(id,orderId,actorName,action,detail,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM customs_documents WHERE id=? AND sourceHash=?)',
      id(),
      key,
      m.name,
      '상업송장 발행',
      input.invoiceNo + ' · ' + input.currency,
      stamp,
      requestId,
      sourceHash,
    ),
  ]);
  if (!result[0].meta.changes) {
    const winner = await first<{ id: string }>(
      'SELECT id FROM customs_documents WHERE orderId=? AND sourceHash=?',
      key,
      sourceHash,
    );
    ensure(
      winner,
      '초안·패킹·항편 또는 오더가 변경되었습니다. 다시 확인하세요.',
      409,
    );
    return { id: winner.id };
  }
  return { id: requestId };
}
