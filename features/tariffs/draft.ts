import { majorAmount, toMinorUnits, type Currency } from '@/domain/money';
import { localInput, toUtc } from '@/domain/orders';
import { ensure } from '@/domain/validation';
import {
  defaultTariffPolicy,
  type TariffPolicy,
  type VisibleTariffRules,
} from '@/domain/tariffs/types';
import { validateTariffRules } from '@/domain/tariffs/validation';

export interface PeriodDraft {
  label: string;
  validFrom: string;
  validUntil: string;
  percent: string;
  source: string;
}
export interface PolicyDraft {
  minimum: string;
  fuelMode: TariffPolicy['fuelMode'];
  periods: PeriodDraft[];
}
export type TariffDraft = Record<'merchant' | 'driver', PolicyDraft>;
export const emptyPeriod = (): PeriodDraft => ({
  label: '',
  validFrom: '',
  validUntil: '',
  percent: '',
  source: '',
});
export function tariffDraft(
  rules: VisibleTariffRules | undefined,
  currency: Currency,
  zone: string,
): TariffDraft {
  const policy = (p: TariffPolicy = defaultTariffPolicy()): PolicyDraft => ({
    minimum: String(majorAmount(p.minimumAmount, currency)),
    fuelMode: p.fuelMode,
    periods: p.periods.map((r) => ({
      ...r,
      validFrom: localInput(r.validFrom, zone),
      validUntil: localInput(r.validUntil, zone),
      percent: String(r.basisPoints / 100),
    })),
  });
  return { merchant: policy(rules?.merchant), driver: policy(rules?.driver) };
}
export function tariffRulesFromDraft(
  draft: TariffDraft,
  currency: Currency,
  zone: string,
) {
  const policy = (p: PolicyDraft) => {
    ensure(
      p.minimum.trim() !== '',
      '최소 운임을 입력하세요. 미적용은 0입니다.',
    );
    return {
      minimumAmount: toMinorUnits(Number(p.minimum), currency),
      fuelMode: p.fuelMode,
      periods:
        p.fuelMode === 'included'
          ? []
          : p.periods.map((r) => {
              ensure(
                r.percent.trim() !== '',
                '유류할증률을 입력하세요. 0%도 입력할 수 있습니다.',
              );
              const scaled = Number(r.percent) * 100;
              ensure(
                Number.isFinite(scaled) &&
                  Math.abs(scaled - Math.round(scaled)) < 0.000001,
                '유류할증률은 소수 둘째 자리까지 입력하세요.',
              );
              return {
                label: r.label,
                source: r.source,
                validFrom: toUtc(r.validFrom, zone),
                validUntil: toUtc(r.validUntil, zone),
                basisPoints: Math.round(scaled),
              };
            }),
    };
  };
  return validateTariffRules({
    version: 1,
    merchant: policy(draft.merchant),
    driver: policy(draft.driver),
  });
}
