import type { Currency } from '../money';
import type { RateUnit } from '../flights';
export interface ContractTier {
  upTo: number | null;
  unitPrice: number;
}
export interface ContractTerms {
  merchantId: string;
  currency: Currency;
  name: string;
  validFrom: string;
  validUntil: string;
  unit: RateUnit;
  tiers: ContractTier[];
  active: number;
}
export interface MerchantContract extends ContractTerms {
  id: string;
  flightId: string;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface ContractRecord extends Omit<MerchantContract, 'tiers'> {
  tiers: string;
}
export interface ContractAssessment extends MerchantContract {
  quantity: number;
  bandIndex: number;
  lowerExclusive: number;
  upperInclusive: number | null;
  unitPrice: number;
}
