import { date, ensure, number, text } from '../validation';
import {
  defaultWeightRules,
  type BoxMeasurement,
  type WeightPolicy,
  type WeightRules,
} from './types';

function record(value: unknown, label: string): Record<string, unknown> {
  ensure(
    value && typeof value === 'object' && !Array.isArray(value),
    `${label}을 확인하세요.`,
  );
  return value as Record<string, unknown>;
}
export function scaledNumber(
  value: unknown,
  label: string,
  min: number,
  max: number,
  scale: number,
) {
  const n = number(value, label, min, max);
  ensure(
    Math.abs(n * scale - Math.round(n * scale)) < 0.000001,
    `${label}: 소수 ${scale === 10 ? '첫째' : '둘째'} 자리까지 입력하세요.`,
  );
  return Math.round(n * scale) / scale;
}
function policy(value: unknown): WeightPolicy {
  const p = record(value, '중량 산정 기준');
  ensure(
    p.basis === 'actual' || p.basis === 'greater',
    '실중량 또는 실중량·부피중량 중 큰 값을 선택하세요.',
  );
  ensure(
    p.aggregation === 'shipment' || p.aggregation === 'piece',
    '건 전체 또는 박스별 산정을 선택하세요.',
  );
  ensure(
    [0.01, 0.1, 0.5, 1].includes(p.roundingKg as number),
    '중량 올림은 0.01·0.1·0.5·1kg를 선택하세요.',
  );
  return {
    basis: p.basis,
    aggregation: p.aggregation,
    divisor: number(p.divisor, '부피중량 제수', 1000, 100000, true),
    roundingKg: p.roundingKg as number,
  };
}
export function validateWeightRules(value: unknown): WeightRules {
  if (value === undefined) return defaultWeightRules();
  const r = record(value, '중량 요율');
  ensure(r.version === 1, '중량 요율 버전을 확인하세요.');
  const validFrom =
    r.validFrom == null || r.validFrom === ''
      ? null
      : date(r.validFrom, '적용 시작');
  const validUntil =
    r.validUntil == null || r.validUntil === ''
      ? null
      : date(r.validUntil, '적용 종료');
  ensure(
    !validFrom || !validUntil || validFrom < validUntil,
    '적용 종료는 시작 이후여야 합니다.',
  );
  return {
    version: 1,
    name: text(r.name, '중량 기준명', 80),
    validFrom,
    validUntil,
    merchant: policy(r.merchant),
    driver: policy(r.driver),
  };
}
export function readWeightRules(json?: string): WeightRules {
  if (!json || json === '{}') return defaultWeightRules();
  return validateWeightRules(JSON.parse(json));
}
export function assertWeightWindow(
  r: Pick<WeightRules, 'validFrom' | 'validUntil'>,
  timestamp: string,
) {
  ensure(
    (!r.validFrom || r.validFrom <= timestamp) &&
      (!r.validUntil || timestamp < r.validUntil),
    '선택한 단가의 접수 적용 기간이 아닙니다. 최신 항편·단가를 확인하세요.',
    409,
  );
}
export function validateMeasurements(
  value: unknown,
  boxes: number,
  weight: number,
): BoxMeasurement[] {
  if (value === undefined) return [];
  ensure(
    Array.isArray(value) && value.length <= 50,
    '박스 규격은 최대 50종까지 입력하세요.',
  );
  if (!value.length) return [];
  const rows = value.map((v, i) => {
    const r = record(v, `${i + 1}번 박스 규격`);
    return {
      count: number(r.count, '동일 규격 박스 수', 1, 300, true),
      weightKg: scaledNumber(
        r.weightKg,
        '박스 1개 실중량(kg)',
        0.01,
        30000,
        100,
      ),
      lengthCm: scaledNumber(r.lengthCm, '가로(cm)', 0.1, 1000, 10),
      widthCm: scaledNumber(r.widthCm, '세로(cm)', 0.1, 1000, 10),
      heightCm: scaledNumber(r.heightCm, '높이(cm)', 0.1, 1000, 10),
    };
  });
  ensure(
    rows.reduce((sum, r) => sum + r.count, 0) === boxes,
    '규격별 박스 수 합계가 총 박스 수와 다릅니다.',
  );
  ensure(
    rows.reduce((sum, r) => sum + Math.round(r.weightKg * 100) * r.count, 0) ===
      Math.round(weight * 100),
    '규격별 실중량 합계가 총 실중량과 다릅니다.',
  );
  return rows;
}
