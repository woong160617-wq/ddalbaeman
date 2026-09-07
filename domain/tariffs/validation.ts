import { date, ensure, number, text } from '../validation';
import {
  defaultTariffRules,
  type FuelPeriod,
  type TariffPolicy,
  type TariffRules,
} from './types';

function record(value: unknown): Record<string, unknown> {
  ensure(
    value && typeof value === 'object' && !Array.isArray(value),
    '최소 운임·유류할증 설정을 확인하세요.',
  );
  return value as Record<string, unknown>;
}
function instant(value: unknown, label: string) {
  ensure(
    typeof value === 'string' && /T.+(?:Z|[+-]\d{2}:\d{2})$/.test(value),
    `${label}: 시간대가 있는 일시를 입력하세요.`,
  );
  return date(value, label);
}
export function validateTariffPolicy(value: unknown): TariffPolicy {
  const p = record(value);
  ensure(
    p.fuelMode === 'included' || p.fuelMode === 'separate',
    '유류할증 포함/미부과 또는 별도 부과를 선택하세요.',
  );
  ensure(
    Array.isArray(p.periods) && p.periods.length <= 24,
    '유류할증 기간은 최대 24개까지 입력하세요.',
  );
  const periods: FuelPeriod[] = p.periods
    .map((value) => {
      const r = record(value);
      const validFrom = instant(r.validFrom, '유류할증 시작'),
        validUntil = instant(r.validUntil, '유류할증 종료');
      ensure(
        validFrom.endsWith(':00.000Z') && validUntil.endsWith(':00.000Z'),
        '유류할증 적용 일시는 분 단위로 입력하세요.',
      );
      ensure(validFrom < validUntil, '유류할증 종료는 시작 이후여야 합니다.');
      return {
        label: text(r.label, '유류할증 기간명', 60),
        validFrom,
        validUntil,
        basisPoints: number(
          r.basisPoints,
          '유류할증률(0.01% 단위)',
          0,
          10000,
          true,
        ),
        source: text(r.source, '요율 근거·계약 메모', 300),
      };
    })
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  for (let i = 1; i < periods.length; i++) {
    ensure(
      periods[i - 1].validUntil <= periods[i].validFrom,
      '유류할증 적용 기간이 겹칩니다. 종료 시각은 다음 기간 시작과 같을 수 있습니다.',
    );
  }
  ensure(
    p.fuelMode === 'separate' ? periods.length > 0 : periods.length === 0,
    p.fuelMode === 'separate'
      ? '별도 부과는 적용 기간을 등록하세요. 0%도 명시할 수 있습니다.'
      : '포함/미부과는 별도 유류할증 기간을 비워야 합니다.',
  );
  return {
    minimumAmount: number(
      p.minimumAmount,
      '최소 운임(최소 화폐단위)',
      0,
      1e12,
      true,
    ),
    fuelMode: p.fuelMode,
    periods,
  };
}
export function validateTariffRules(value: unknown): TariffRules {
  if (value === undefined) return defaultTariffRules();
  const r = record(value);
  ensure(r.version === 1, '운임 설정 버전을 확인하세요.');
  return {
    version: 1,
    merchant: validateTariffPolicy(r.merchant),
    driver: validateTariffPolicy(r.driver),
  };
}
export function readTariffRules(json?: string): TariffRules {
  return !json || json === '{}'
    ? defaultTariffRules()
    : validateTariffRules(JSON.parse(json));
}
export function fuelPeriodAt(policy: TariffPolicy, pricedAt: string) {
  const stamp = instant(pricedAt, '운임 산출 시각');
  if (policy.fuelMode === 'included') return null;
  const period = policy.periods.find(
    (p) => p.validFrom <= stamp && stamp < p.validUntil,
  );
  ensure(
    period,
    '접수 시각에 적용할 유류할증 기간이 없습니다. 관리자에게 요율 등록을 요청하세요.',
    409,
  );
  return period;
}
