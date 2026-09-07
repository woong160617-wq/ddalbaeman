import { formatMoney, majorAmount, type Currency } from '../money';
import type { TariffAssessment, TariffPolicy } from './types';
export function tariffPolicyText(p: TariffPolicy, currency: Currency) {
  return `건별 최소 ${formatMoney(p.minimumAmount, currency)} · 유류할증 ${p.fuelMode === 'included' ? '포함/미부과' : `별도 (${p.periods.length}개 기간)`}`;
}
export function tariffBasisText(t: TariffAssessment, currency: Currency) {
  return `기본 ${formatMoney(t.baseAmount, currency)} + 최소 운임 보정 ${formatMoney(t.minimumTopUp, currency)} = 운임 ${formatMoney(t.freightAmount, currency)} · 유류할증 ${t.fuelMode === 'included' ? '포함/미부과' : `${t.fuelBasisPoints / 100}% (${formatMoney(t.fuelAmount, currency)})`} → 합계 ${formatMoney(t.totalAmount, currency)}`;
}
export const tariffCsvHeaders = [
  '기본 운임',
  '건별 최소 운임',
  '최소 운임 보정',
  '할증 전 운임',
  '유류할증 방식',
  '유류할증률(%)',
  '유류할증액',
  '운임 합계',
  '유류할증 기간명',
  '유류할증 시작(UTC)',
  '유류할증 종료(UTC,미포함)',
  '유류할증 근거',
  '요율 적용시각(UTC)',
];
export function tariffCsvCells(
  t?: TariffAssessment,
  currency: Currency = 'KRW',
) {
  return t
    ? [
        majorAmount(t.baseAmount, currency),
        majorAmount(t.minimumAmount, currency),
        majorAmount(t.minimumTopUp, currency),
        majorAmount(t.freightAmount, currency),
        t.fuelMode === 'included' ? '포함/미부과' : '별도',
        t.fuelBasisPoints / 100,
        majorAmount(t.fuelAmount, currency),
        majorAmount(t.totalAmount, currency),
        t.period?.label || '',
        t.period?.validFrom || '',
        t.period?.validUntil || '',
        t.period?.source || '',
        t.pricedAt,
      ]
    : tariffCsvHeaders.map(() => '');
}
