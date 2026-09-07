import { charge, type VisibleRate } from '@/domain/flights';
import { assessWeight } from '@/domain/weights/calculate';
import { defaultWeightPolicy, needsMeasurements } from '@/domain/weights/types';
import {
  assertWeightWindow,
  scaledNumber,
  validateMeasurements,
} from '@/domain/weights/validation';
import { ensure, number } from '@/domain/validation';
import { measurementValues, type MeasurementDraft } from './measurements-form';
import { assessTariff } from '@/domain/tariffs/calculate';
import { defaultTariffPolicy } from '@/domain/tariffs/types';
import { contractCharge } from '@/domain/contracts/calculate';
export function quoteOrder(
  rate: VisibleRate | undefined,
  weight: string,
  boxes: string,
  drafts: MeasurementDraft[],
) {
  if (!rate?.merchant) return { error: '선택한 통화의 단가가 없습니다.' };
  try {
    const actual = scaledNumber(
      Number(weight),
      '총 실중량(kg)',
      0.01,
      30000,
      100,
    );
    const count = number(Number(boxes), '박스 수', 1, 300, true);
    const rows = validateMeasurements(measurementValues(drafts), count, actual);
    const rules = rate.weightRules;
    const context = {
      name: rules?.name || '기본 중량 기준',
      validFrom: rules?.validFrom || null,
      validUntil: rules?.validUntil || null,
    };
    const stamp = new Date().toISOString();
    assertWeightWindow(context, stamp);
    const policy =
      rate.merchant.unit === 'kg'
        ? rules?.merchant || defaultWeightPolicy
        : defaultWeightPolicy;
    ensure(
      rows.length || !(rate.requiresMeasurements || needsMeasurements(policy)),
      '이 단가는 박스 규격 입력이 필요합니다.',
    );
    const assessment = assessWeight(policy, actual, rows, context, stamp);
    const base = rate.contract
      ? contractCharge(rate.contract, assessment.chargeableKg, count, stamp)
      : charge(
          rate.merchant.unit,
          rate.merchant.unitPrice,
          assessment.chargeableKg,
          count,
        );
    const tariff = assessTariff(
      base.amount,
      rate.tariffRules?.merchant || defaultTariffPolicy(),
      stamp,
    );
    return {
      charge: {
        ...base,
        amount: tariff.totalAmount,
        tariff,
        weight: assessment,
      },
      error: '',
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : '물량을 확인하세요.' };
  }
}
