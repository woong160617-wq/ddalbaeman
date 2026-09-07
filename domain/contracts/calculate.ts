import { charge } from '../flights';
import { ensure } from '../validation';
import { contractApplies } from './validation';
import type { MerchantContract, ContractAssessment } from './types';
export function contractCharge(
  c: MerchantContract,
  weight: number,
  boxes: number,
  stamp: string,
) {
  ensure(
    contractApplies(c, stamp),
    '계약 적용 기간이 변경되었습니다. 최신 항편을 불러오세요.',
    409,
  );
  const quantity = c.unit === 'kg' ? weight : c.unit === 'box' ? boxes : 1;
  const bandIndex = c.tiers.findIndex(
    (t) =>
      t.upTo === null || Math.round(quantity * 100) <= Math.round(t.upTo * 100),
  );
  ensure(bandIndex >= 0, '적용할 계약 단가 구간이 없습니다.');
  const tier = c.tiers[bandIndex];
  const contract: ContractAssessment = {
    ...c,
    tiers: c.tiers.map((t) => ({ ...t })),
    quantity,
    bandIndex,
    lowerExclusive: bandIndex === 0 ? 0 : c.tiers[bandIndex - 1].upTo!,
    upperInclusive: tier.upTo,
    unitPrice: tier.unitPrice,
  };
  return { ...charge(c.unit, tier.unitPrice, weight, boxes), contract };
}
