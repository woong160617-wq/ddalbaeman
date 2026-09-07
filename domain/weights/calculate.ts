import { ensure } from '../validation';
import {
  needsMeasurements,
  type BoxMeasurement,
  type WeightAssessment,
  type WeightPolicy,
  type WeightRules,
} from './types';

// Dimensions are integer mm; comparisons and upward rounding use exact rational kg.
function mm3(r: BoxMeasurement) {
  return (
    BigInt(Math.round(r.lengthCm * 10)) *
    BigInt(Math.round(r.widthCm * 10)) *
    BigInt(Math.round(r.heightCm * 10))
  );
}
function ceilKg(numerator: bigint, denominator: bigint, step: bigint) {
  const d = denominator * step;
  return ((numerator * BigInt(100) + d - BigInt(1)) / d) * step;
}
function larger(n: bigint, d: bigint, actualHundredths: bigint) {
  return n * BigInt(100) > actualHundredths * d
    ? [n, d]
    : [actualHundredths, BigInt(100)];
}
export function assessWeight(
  policy: WeightPolicy,
  actualKg: number,
  rows: BoxMeasurement[],
  context: Pick<WeightRules, 'name' | 'validFrom' | 'validUntil'>,
  pricedAt: string,
): WeightAssessment {
  ensure(
    rows.length || !needsMeasurements(policy),
    '이 단가는 박스별 실중량과 가로·세로·높이가 필요합니다.',
  );
  const actual = BigInt(Math.round(actualKg * 100));
  const volume = rows.reduce(
    (sum, r) => sum + mm3(r) * BigInt(r.count),
    BigInt(0),
  );
  const divisor = BigInt(policy.divisor) * BigInt(1000);
  const step = BigInt(Math.round(policy.roundingKg * 100));
  let charged: bigint;
  if (policy.aggregation === 'piece') {
    charged = rows.reduce((sum, r) => {
      const a = BigInt(Math.round(r.weightKg * 100));
      const [n, d] =
        policy.basis === 'greater'
          ? larger(mm3(r), divisor, a)
          : [a, BigInt(100)];
      return sum + ceilKg(n, d, step) * BigInt(r.count);
    }, BigInt(0));
  } else {
    const [n, d] =
      policy.basis === 'greater'
        ? larger(volume, divisor, actual)
        : [actual, BigInt(100)];
    charged = ceilKg(n, d, step);
  }
  const chargeableKg = Number(charged) / 100;
  ensure(
    chargeableKg > 0 && chargeableKg <= 1000000,
    '산출 중량은 1,000,000kg 이하여야 합니다. 규격과 제수를 확인하세요.',
  );
  return {
    version: 1,
    policyName: context.name,
    validFrom: context.validFrom,
    validUntil: context.validUntil,
    pricedAt,
    policy: { ...policy },
    actualKg,
    chargeableKg,
    volumeM3: rows.length ? Number(volume) / 1e9 : null,
    volumetricKg: rows.length ? Number(volume) / Number(divisor) : null,
  };
}
