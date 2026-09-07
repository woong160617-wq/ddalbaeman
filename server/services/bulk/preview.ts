import type { Member, Partner } from '@/domain/types';
import type { Flight, FlightRate } from '@/domain/flights';
import { database, first, id, now, statement } from '@/server/db';
import { ensure, text, uuid, AppError } from '@/domain/validation';
import { parseCurrency } from '@/domain/money';
import { readBulk } from './workbook';
import { packingUpload, digest } from '../packing/files';
import { prepareOrder } from '../create-order';
import { activeContracts } from '../contracts/query';
import { quoteFlightCharges } from '../flights/pricing';
import { bulkRole, bulkAccess } from './access';
import { getMapping } from '../mappings/profiles';
import { readMapped } from '../mappings/workbook';
import type { ImportSpec } from '@/domain/mappings/types';
export async function previewBulk(member: Member, request: Request) {
  bulkRole(member);
  const u = await packingUpload(request),
    requestId = uuid(u.form.get('requestId')),
    flightId = uuid(u.form.get('flightId')),
    merchantId =
      member.role === 'merchant'
        ? member.partnerId!
        : uuid(u.form.get('merchantId'));
  const fileHash = await digest(u.bytes),
    mappingId = String(u.form.get('mappingId') || ''),
    mappingRevision = String(u.form.get('mappingRevision') || ''),
    prior = await first<{ id: string }>(
      'SELECT id FROM bulk_batches WHERE id=?',
      requestId,
    );
  if (prior) {
    const b = await bulkAccess(member, requestId);
    const oldMapping = b.mappingSnapshot ? JSON.parse(b.mappingSnapshot) : null;
    ensure(
      b.fileHash === fileHash &&
        b.flightId === flightId &&
        b.merchantId === merchantId &&
        (oldMapping?.id || '') === mappingId &&
        (oldMapping?.revision || '') === mappingRevision,
      '다른 파일에 사용된 요청 번호입니다.',
      409,
    );
    return { id: requestId };
  }
  const flight = await first<Flight>(
      'SELECT * FROM flights WHERE id=?',
      flightId,
    ),
    merchant = await first<Partner>(
      "SELECT * FROM partners WHERE id=? AND kind='merchant' AND active=1",
      merchantId,
    );
  ensure(flight && merchant, '항편과 화주를 확인하세요.');
  const mapping = mappingId
    ? await getMapping(
        member,
        mappingId,
        'order_import',
        merchantId,
        mappingRevision,
      )
    : null;
  const rows = mapping
      ? readMapped(u.bytes, mapping.spec as ImportSpec)
      : readBulk(u.bytes).map((values, i) => ({
          values,
          rowNumber: i + 2,
          error: '',
        })),
    stamp = now(),
    contracts = await activeContracts([flightId], merchantId, stamp),
    refs = new Set<string>();
  const prepared = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i].values;
    let externalRef =
        typeof r[0] === 'string' || typeof r[0] === 'number'
          ? String(r[0])
          : '',
      payload: Record<string, unknown> = {},
      amount = 0,
      currency = 'KRW',
      status = 'valid',
      error = '',
      sourceHash = '',
      orderId = id();
    try {
      ensure(!rows[i].error, rows[i].error);
      externalRef = text(externalRef, '참조번호', 100)
        .normalize('NFKC')
        .toUpperCase();
      ensure(!refs.has(externalRef), '파일 내 참조번호가 중복됩니다.');
      refs.add(externalRef);
      ensure(
        typeof r[2] === 'string' && typeof r[5] === 'string',
        '전화번호 셀은 텍스트 형식으로 입력하세요.',
      );
      currency = parseCurrency(r[9]);
      ensure(
        typeof r[10] === 'string' && /T.*(Z|[+-]\d{2}:\d{2})$/.test(r[10]),
        '픽업 준비시간에 시간대를 포함하세요.',
      );
      payload = {
        merchantId,
        flightId,
        currency,
        customerName: r[1],
        customerPhone: r[2],
        customerAddress: r[3],
        pickupAddress: r[4],
        pickupPhone: r[5],
        items: r[6],
        boxes: Number(r[7]),
        weight: Number(r[8]),
        pickupAt: r[10],
        notes: text(r[11] || '', '요청사항', 1000, false),
        saveCustomer: true,
        ...(r[12]
          ? { measurements: JSON.parse(text(r[12], '규격 JSON', 20000)) }
          : {}),
      };
      sourceHash = await digest(JSON.stringify(payload));
      const hash = await digest(merchantId + '\n' + externalRef);
      orderId =
        hash.slice(0, 8) +
        '-' +
        hash.slice(8, 12) +
        '-4' +
        hash.slice(13, 16) +
        '-a' +
        hash.slice(17, 20) +
        '-' +
        hash.slice(20, 32);
      const key = await first<{ sourceHash: string }>(
        'SELECT sourceHash FROM bulk_keys WHERE id=?',
        orderId,
      );
      ensure(
        !key || key.sourceHash === sourceHash,
        '이미 다른 내용으로 사용한 참조번호입니다.',
      );
      const existing = key
        ? await first<{ fee: number }>(
            'SELECT fee FROM orders WHERE id=?',
            orderId,
          )
        : null;
      if (existing) {
        status = 'done';
        amount = existing.fee;
      } else {
        const rate = await first<FlightRate>(
          'SELECT * FROM flight_rates WHERE flightId=? AND currency=?',
          flightId,
          currency,
        );
        ensure(rate, '선택한 항편에 해당 통화 단가가 없습니다.');
        const matches = contracts.filter((c) => c.currency === currency);
        ensure(matches.length <= 1, '중복 계약을 확인하세요.');
        const contract = matches[0];
        amount = quoteFlightCharges(rate, payload, stamp, contract, false)
          .merchant.amount;
        payload = {
          ...payload,
          requestId: orderId,
          flightRevision: flight.revision,
          rateRevision: rate.revision,
          quotedAmount: amount,
          ...(contract
            ? { contractId: contract.id, contractRevision: contract.revision }
            : {}),
        };
        await prepareOrder(member, payload);
      }
    } catch (e) {
      if (!(e instanceof AppError) && !(e instanceof SyntaxError)) throw e;
      status = 'invalid';
      error =
        e instanceof SyntaxError
          ? '규격 JSON 형식을 확인하세요.'
          : (e as Error).message;
    }
    prepared.push({
      id: id(),
      rowNumber: rows[i].rowNumber,
      externalRef,
      orderId,
      sourceHash,
      payload: JSON.stringify(payload),
      currency,
      amount,
      status,
      error,
    });
  }
  await database().batch([
    statement(
      'INSERT INTO bulk_batches(id,merchantId,actorId,filename,fileHash,flightId,createdAt,mappingSnapshot) VALUES(?,?,?,?,?,?,?,?)',
      requestId,
      merchantId,
      member.id,
      u.name,
      fileHash,
      flightId,
      stamp,
      mapping ? JSON.stringify(mapping) : '',
    ),
    ...prepared.map((r) =>
      statement(
        'INSERT INTO bulk_rows(id,batchId,rowNumber,externalRef,orderId,sourceHash,payload,currency,amount,status,error,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
        r.id,
        requestId,
        r.rowNumber,
        r.externalRef,
        r.orderId,
        r.sourceHash,
        r.payload,
        r.currency,
        r.amount,
        r.status,
        r.error,
        stamp,
      ),
    ),
  ]);
  return { id: requestId };
}
