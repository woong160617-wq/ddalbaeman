import {describeTerms} from '@/server/services/staff/describe';
import {approvedBatch} from '@/server/services/staff/approval-batch';
import type { Member } from '@/domain/types';
import type { ContractRecord } from '@/domain/contracts/types';
import { contractTerms, contractView } from '@/domain/contracts/validation';
import { admin } from '@/server/auth';
import { ensure, uuid } from '@/domain/validation';
import { database, first, statement, id, now } from '@/server/db';
import { visibleFlight, flightAudit } from '../flights/access';
import { contractMerchant } from './query';
export async function saveContract(
  member: Member,
  flightId: string,
  data: Record<string, unknown>,
  contractId?: string,
) {
  admin(member);
  const terms = contractTerms(data),
    key = contractId || uuid(data.requestId);
  const prior = await first<ContractRecord>(
    'SELECT * FROM flight_contracts WHERE id=?',
    key,
  );
  if (prior) {
    ensure(
      prior.flightId === flightId &&
        prior.merchantId === terms.merchantId &&
        prior.currency === terms.currency,
      '다른 항편·화주·통화의 계약입니다.',
      409,
    );
    if (!contractId) {
      const old = contractView(prior);
      ensure(
        Object.entries(terms).every(
          ([k, v]) =>
            JSON.stringify(old[k as keyof typeof old]) === JSON.stringify(v),
        ),
        '다른 계약에 사용된 요청 번호입니다.',
        409,
      );
      return { id: key };
    }
    ensure(
      prior.revision === data.revision,
      '계약이 변경되었습니다. 목록을 새로고침하세요.',
      409,
    );
  } else ensure(!contractId, '계약을 찾을 수 없습니다.', 404);
  const flight = await visibleFlight(member, flightId);
  ensure(
    flight.revision === data.flightRevision,
    '항편 또는 계약이 변경되었습니다. 목록을 새로고침하세요.',
    409,
  );
  ensure(
    flight.status === 'open' || flight.status === 'closed',
    '종료된 항편의 계약은 변경할 수 없습니다.',
    409,
  );
  await contractMerchant(member, terms.merchantId);
  ensure(
    await first(
      'SELECT id FROM flight_rates WHERE flightId=? AND currency=?',
      flightId,
      terms.currency,
    ),
    '해당 통화의 항편 기본 단가를 먼저 등록하세요.',
  );
  if (terms.active)
    ensure(
      !(await first(
        'SELECT id FROM flight_contracts WHERE flightId=? AND merchantId=? AND currency=? AND active=1 AND id<>? AND validFrom<? AND validUntil>? LIMIT 1',
        flightId,
        terms.merchantId,
        terms.currency,
        key,
        terms.validUntil,
        terms.validFrom,
      )),
      '같은 화주·통화의 계약 기간이 겹칩니다.',
      409,
    );
  const revision = id(),
    stamp = now();
  const row = { ...terms, tiers: JSON.stringify(terms.tiers) };
  const changed = prior
    ? statement(
        `UPDATE flight_contracts SET ${Object.keys(row)
          .map((k) => `${k}=?`)
          .join(
            ',',
          )},revision=?,updatedAt=? WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)`,
        ...Object.values(row),
        revision,
        stamp,
        key,
        prior.revision,
        flightId,
        revision,
      )
    : statement(
        `INSERT INTO flight_contracts(id,flightId,${Object.keys(row).join(',')},revision,createdAt,updatedAt) SELECT ?,?,${Object.keys(
          row,
        )
          .map(() => '?')
          .join(
            ',',
          )},?,?,? WHERE EXISTS(SELECT 1 FROM flights WHERE id=? AND revision=?)`,
        key,
        flightId,
        ...Object.values(row),
        revision,
        stamp,
        stamp,
        flightId,
        revision,
      );
  // Every mutation changes the parent flight revision, serializing overlap checks and concurrent order intake.
  const result = await approvedBatch(member, 'contract', flightId, {...data, approvalContractId:contractId||null}, `${flight.code} · 화주 계약\n${describeTerms({...terms, tiers:terms.tiers.map(t=>({...t,unitPrice:t.unitPrice/(terms.currency==='CNY'||terms.currency==='USD'?100:1)}))})}`, [
    statement(
      'UPDATE flights SET revision=?,updatedAt=? WHERE id=? AND revision=?',
      revision,
      stamp,
      flightId,
      flight.revision,
    ),
    changed,
    flightAudit(
      member,
      flightId,
      prior ? '화주 계약 변경' : '화주 계약 등록',
      JSON.stringify({ contractId: key, ...terms }),
      revision,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1 && result[1].meta.changes === 1,
    '동시에 항편 또는 계약이 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: key };
}
