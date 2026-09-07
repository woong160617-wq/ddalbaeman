import type { Member } from '@/domain/types';
import type { ContractRecord } from '@/domain/contracts/types';
import { contractView } from '@/domain/contracts/validation';
import { admin } from '@/server/auth';
import { ensure, text, number } from '@/domain/validation';
import { parseCurrency } from '@/domain/money';
import { all, first, now } from '@/server/db';
import { visibleFlight } from '../flights/access';
export async function contractMerchant(
  member: Member,
  requested: string | null,
) {
  if (member.role === 'driver') {
    ensure(!requested, '기사는 화주 계약을 조회할 수 없습니다.', 403);
    return null;
  }
  if (member.role === 'merchant') {
    ensure(
      !requested || requested === member.partnerId,
      '본인 업체 계약만 조회할 수 있습니다.',
      403,
    );
    return member.partnerId;
  }
  if (!requested) return null;
  ensure(
    await first(
      "SELECT id FROM partners WHERE id=? AND kind='merchant' AND active=1",
      requested,
    ),
    '사용 가능한 화주를 선택하세요.',
  );
  return requested;
}
export async function activeContracts(
  flightIds: string[],
  merchantId: string | null,
  stamp = now(),
) {
  if (!merchantId || !flightIds.length) return [];
  return (
    await all<ContractRecord>(
      'SELECT * FROM flight_contracts WHERE flightId IN (SELECT value FROM json_each(?)) AND merchantId=? AND active=1 AND validFrom<=? AND validUntil>?',
      JSON.stringify(flightIds),
      merchantId,
      stamp,
      stamp,
    )
  ).map(contractView);
}
export async function listContracts(
  member: Member,
  flightId: string,
  params: URLSearchParams,
) {
  admin(member);
  const flight = await visibleFlight(member, flightId);
  const merchantId = text(params.get('merchantId'), '화주'),
    currency = parseCurrency(params.get('currency'));
  await contractMerchant(member, merchantId);
  const page = number(
      Number(params.get('page') || 0),
      '페이지',
      0,
      10000,
      true,
    ),
    pageSize = 20;
  const [rows, count] = await Promise.all([
    all<ContractRecord>(
      'SELECT * FROM flight_contracts WHERE flightId=? AND merchantId=? AND currency=? ORDER BY validFrom DESC,id LIMIT ? OFFSET ?',
      flightId,
      merchantId,
      currency,
      pageSize,
      page * pageSize,
    ),
    first<{ n: number }>(
      'SELECT COUNT(*) n FROM flight_contracts WHERE flightId=? AND merchantId=? AND currency=?',
      flightId,
      merchantId,
      currency,
    ),
  ]);
  return {
    contracts: rows.map(contractView),
    total: count?.n || 0,
    pageSize,
    flightRevision: flight.revision,
  };
}
