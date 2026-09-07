import { number, ensure } from '../validation';
import { fuelPeriodAt } from './validation';
import type { TariffPolicy, TariffAssessment } from './types';

export function assessTariff(
  baseAmount: number,
  policy: TariffPolicy,
  pricedAt: string,
): TariffAssessment {
  number(baseAmount, '기본 운임', 0, 1e12, true);
  const period = fuelPeriodAt(policy, pricedAt);
  const freightAmount = Math.max(baseAmount, policy.minimumAmount);
  const basisPoints = period?.basisPoints || 0;
  // Round once at the currency's minor unit, including exact half-cent cases.
  const fuelAmount = Number(
    (BigInt(freightAmount) * BigInt(basisPoints) + BigInt(5000)) /
      BigInt(10000),
  );
  const totalAmount = freightAmount + fuelAmount;
  ensure(
    Number.isSafeInteger(totalAmount) && totalAmount <= 1e12,
    '최소 운임·유류할증 포함 금액이 오더 한도를 초과했습니다.',
  );
  return {
    version: 1,
    pricedAt,
    baseAmount,
    minimumAmount: policy.minimumAmount,
    minimumTopUp: freightAmount - baseAmount,
    freightAmount,
    fuelMode: policy.fuelMode,
    fuelBasis: 'freight_after_minimum',
    fuelBasisPoints: basisPoints,
    fuelAmount,
    totalAmount,
    period: period ? { ...period } : null,
  };
}
