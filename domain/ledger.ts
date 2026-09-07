import type { Currency } from './money';
import { ensure } from './validation';
export interface Voucher {
  id: string;
  number: string;
  partnerId: string;
  partnerName: string;
  partnerKind: string;
  invoiceId: string;
  currency: Currency;
  kind: 'adjustment' | 'refund';
  direction: 'receivable' | 'payable';
  amount: number;
  settled: number;
  period: string;
  dueDate: string;
  reason: string;
  reference: string;
  createdName: string;
  createdAt: string;
  revision: string;
  payload?: string;
  createdBy?: string;
}
export interface LedgerSettlement {
  id: string;
  voucherId: string;
  targetType: string;
  targetId: string;
  kind: 'cash' | 'offset';
  amount: number;
  period: string;
  businessDate: string;
  reference: string;
  reason: string;
  actorName: string;
  createdAt: string;
}
export interface FxRate {
  id: string;
  period: string;
  fromCurrency: Currency;
  toCurrency: Currency;
  rate: string;
  rateDate: string;
  source: string;
  reason: string;
  createdName: string;
}
export interface CloseRow {
  currency: Currency;
  revenue: number;
  purchase: number;
  collected: number;
  disbursed: number;
  receivable: number;
  payable: number;
}
export interface LedgerClose {
  period: string;
  id: string;
  reportCurrency: Currency;
  snapshot: string;
  reason: string;
  actorName: string;
  createdAt: string;
}
export function fxRate(value: unknown) {
  ensure(typeof value==='string','환율은 0보다 큰 소수 8자리 이내로 입력하세요.');
  const s = value;
  ensure(
    /^(?:0|[1-9]\d{0,7})(?:\.\d{1,8})?$/.test(s) && Number(s) > 0,
    '환율은 0보다 큰 소수 8자리 이내로 입력하세요.',
  );
  return s;
}
export function convertMinor(
  amount: number,
  from: Currency,
  to: Currency,
  rate: string,
) {
  ensure(Number.isSafeInteger(amount), '환산 원금 범위를 초과했습니다.');
  const r = fxRate(rate),
    [whole, decimal = ''] = r.split('.'),
    scale = BigInt(10) ** BigInt(decimal.length),
    numerator = BigInt(whole + decimal),
    fromScale = BigInt(['CNY', 'USD'].includes(from) ? 100 : 1),
    toScale = BigInt(['CNY', 'USD'].includes(to) ? 100 : 1);
  const negative = amount < 0,
    n = BigInt(Math.abs(amount)) * numerator * toScale,
    d = scale * fromScale,
    result = (n + d / BigInt(2)) / d;
  ensure(
    result <= BigInt(Number.MAX_SAFE_INTEGER),
    '환산 결과 범위를 초과했습니다.',
  );
  return Number(result) * (negative ? -1 : 1);
}
