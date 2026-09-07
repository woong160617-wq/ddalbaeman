import type { FlightRate } from '@/domain/flights';
import { assessTariff } from '@/domain/tariffs/calculate';
import { readTariffRules } from '@/domain/tariffs/validation';
import { quoteFlightWeight } from './weights';
import { ensure } from '@/domain/validation';
import type { MerchantContract } from '@/domain/contracts/types';
import { contractCharge } from '@/domain/contracts/calculate';

export function quoteFlightCharges(
  rate: FlightRate,
  data: Record<string, unknown>,
  pricedAt: string,
  contract?: MerchantContract,
  verifyQuote = true,
) {
  const quoted = quoteFlightWeight(
    contract ? { ...rate, merchantUnit: contract.unit, merchantRate: 1 } : rate,
    data,
    pricedAt,
  );
  const base = contract
    ? {
        ...contractCharge(
          contract,
          quoted.merchant.weight.chargeableKg,
          Number(data.boxes),
          pricedAt,
        ),
        weight: quoted.merchant.weight,
      }
    : quoted.merchant;
  const rules = readTariffRules(rate.tariffRules);
  const merchant = assessTariff(base.amount, rules.merchant, pricedAt);
  const driver = assessTariff(quoted.driver.amount, rules.driver, pricedAt);
  if (
    verifyQuote && (contract ||
    rules.merchant.fuelMode === 'separate' ||
    data.quotedAmount !== undefined)
  ) {
    ensure(
      data.quotedAmount === merchant.totalAmount,
      '유류할증 적용 시각 또는 예상 금액이 변경되었습니다. 최신 예상 운임을 확인하고 다시 접수하세요.',
      409,
    );
  }
  return {
    ...quoted,
    contractSnapshot: contract
      ? 'contract' in base
        ? base.contract
        : undefined
      : undefined,
    tariffSnapshot: { merchant, driver },
    merchant: {
      ...base,
      amount: merchant.totalAmount,
      tariff: merchant,
    },
    driver: { ...quoted.driver, amount: driver.totalAmount, tariff: driver },
  };
}
export function visibleTariffRules(rate: FlightRate, role: string) {
  const rules = readTariffRules(rate.tariffRules);
  return {
    tariffRules: {
      version: rules.version,
      ...(role !== 'driver' ? { merchant: rules.merchant } : {}),
      ...(role !== 'merchant' ? { driver: rules.driver } : {}),
    },
  };
}
