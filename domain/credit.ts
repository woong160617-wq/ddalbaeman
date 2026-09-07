import type { Currency } from './money';
export interface CreditAccount {
  id: string;
  merchantId: string;
  currency: Currency;
  limitMinor: number;
  enabled: number;
  blockOverdue: number;
  dueDays: number;
  timezone: string;
  revision: string;
}
export interface CreditBalance {
  currency: Currency;
  unbilled: number;
  invoiced: number;
  adjustments: number;
  refundDue: number;
  exposure: number;
  overdue: number;
  days30: number;
  days60: number;
  days90: number;
  daysOver90: number;
  account: CreditAccount | null;
  today: string;
  recommendedDue: string;
}
export interface CreditRequest {
  id: string;
  merchantId: string;
  currency: Currency;
  amount: number;
  summary: string;
  reason: string;
  requesterId: string;
  requesterName: string;
  status: string;
  createdAt: string;
  reviewerName: string;
  reviewNote: string;
  reviewedAt: string;
  expiresAt: string;
  usedAt: string;
}
