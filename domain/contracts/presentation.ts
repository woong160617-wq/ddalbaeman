import type { ContractAssessment, MerchantContract } from './types';
import { majorAmount, formatMoney } from '../money';
export function contractUnit(c: Pick<MerchantContract, 'unit'>) {
  return c.unit === 'kg' ? 'kg' : c.unit === 'box' ? '박스' : '건';
}
export function contractBasisText(c: ContractAssessment) {
  return `${c.name} · ${c.lowerExclusive}${contractUnit(c)} 초과 ~ ${c.upperInclusive === null ? '상한 없음' : `${c.upperInclusive}${contractUnit(c)} 이하`} · 전체 ${c.quantity}${contractUnit(c)}에 ${formatMoney(c.unitPrice, c.currency)}/${contractUnit(c)} 적용`;
}
export const contractCsvHeaders = [
  '화주 계약명',
  '화주 계약 ID',
  '계약 수정 번호',
  '계약 시작(UTC)',
  '계약 종료(UTC,미포함)',
  '계약 구간 하한(초과)',
  '계약 구간 상한(이하)',
  '계약 구간 단가',
];
export function contractCsvCells(c?: ContractAssessment) {
  return c
    ? [
        c.name,
        c.id,
        c.revision,
        c.validFrom,
        c.validUntil,
        c.lowerExclusive,
        c.upperInclusive ?? '상한 없음',
        majorAmount(c.unitPrice, c.currency),
      ]
    : contractCsvHeaders.map(() => '');
}
