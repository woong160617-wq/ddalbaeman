export interface WeightPolicy {
  basis: 'actual' | 'greater';
  divisor: number;
  aggregation: 'shipment' | 'piece';
  roundingKg: number;
}
export interface WeightRules {
  version: 1;
  name: string;
  validFrom: string | null;
  validUntil: string | null;
  merchant: WeightPolicy;
  driver: WeightPolicy;
}
export type VisibleWeightRules = Pick<
  WeightRules,
  'version' | 'name' | 'validFrom' | 'validUntil'
> & {
  merchant?: WeightPolicy;
  driver?: WeightPolicy;
};
export interface BoxMeasurement {
  count: number;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}
export interface WeightAssessment {
  version: 1;
  policyName: string;
  validFrom: string | null;
  validUntil: string | null;
  pricedAt: string;
  policy: WeightPolicy;
  actualKg: number;
  volumetricKg: number | null;
  volumeM3: number | null;
  chargeableKg: number;
}
export interface WeightSnapshot {
  merchant: WeightAssessment;
  driver: WeightAssessment;
}
export const defaultWeightPolicy: WeightPolicy = {
  basis: 'actual',
  divisor: 5000,
  aggregation: 'shipment',
  roundingKg: 0.01,
};
export function defaultWeightRules(): WeightRules {
  return {
    version: 1,
    name: '기본 중량 기준',
    validFrom: null,
    validUntil: null,
    merchant: { ...defaultWeightPolicy },
    driver: { ...defaultWeightPolicy },
  };
}
export function needsMeasurements(policy: WeightPolicy) {
  return policy.basis === 'greater' || policy.aggregation === 'piece';
}
