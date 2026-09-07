export interface FuelPeriod {
  label: string;
  validFrom: string;
  validUntil: string;
  basisPoints: number;
  source: string;
}
export interface TariffPolicy {
  // Monetary values are integer minor units of the enclosing flight currency.
  minimumAmount: number;
  fuelMode: 'included' | 'separate';
  periods: FuelPeriod[];
}
export interface TariffRules {
  version: 1;
  merchant: TariffPolicy;
  driver: TariffPolicy;
}
export interface VisibleTariffRules {
  version: 1;
  merchant?: TariffPolicy;
  driver?: TariffPolicy;
}
export interface TariffAssessment {
  version: 1;
  pricedAt: string;
  baseAmount: number;
  minimumAmount: number;
  minimumTopUp: number;
  freightAmount: number;
  fuelMode: TariffPolicy['fuelMode'];
  fuelBasis: 'freight_after_minimum';
  fuelBasisPoints: number;
  fuelAmount: number;
  totalAmount: number;
  period: FuelPeriod | null;
}
export interface TariffSnapshot {
  merchant: TariffAssessment;
  driver: TariffAssessment;
}
export function defaultTariffPolicy(): TariffPolicy {
  return { minimumAmount: 0, fuelMode: 'included', periods: [] };
}
export function defaultTariffRules(): TariffRules {
  return {
    version: 1,
    merchant: defaultTariffPolicy(),
    driver: defaultTariffPolicy(),
  };
}
