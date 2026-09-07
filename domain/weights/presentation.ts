import type { WeightAssessment, WeightPolicy } from './types';
export function weightPolicyText(p: WeightPolicy) {
  return `${p.basis === 'greater' ? `실중량·부피중량 중 큰 값 (cm³ ÷ ${p.divisor})` : '실중량'} · ${p.aggregation === 'piece' ? '박스별 산정·올림 후 합산' : '건 전체 합산 후 산정·올림'} · ${p.roundingKg}kg 올림`;
}
export function weightBasisText(w?: WeightAssessment) {
  if (!w) return '';
  return `실중량 ${w.actualKg}kg${w.volumetricKg === null ? '' : ` · 부피중량 ${Number(w.volumetricKg.toFixed(6))}kg · ${Number(w.volumeM3!.toFixed(9))}CBM`} → 산정중량 ${w.chargeableKg}kg · ${weightPolicyText(w.policy)}`;
}
export const weightCsvHeaders = [
  '실중량(kg)',
  '부피중량(kg)',
  'CBM',
  '산정중량(kg)',
  '중량 산정 기준',
  '기준명',
  '운임 산출시각(UTC)',
  '접수 적용 시작(UTC)',
  '접수 적용 종료(UTC,미포함)',
];
export function weightCsvCells(w?: WeightAssessment) {
  return w
    ? [
        w.actualKg,
        w.volumetricKg,
        w.volumeM3,
        w.chargeableKg,
        weightPolicyText(w.policy),
        w.policyName,
        w.pricedAt,
        w.validFrom,
        w.validUntil,
      ]
    : weightCsvHeaders.map(() => '');
}
