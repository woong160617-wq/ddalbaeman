import type { Currency } from './money';
import { ensure, text } from './validation';
export type BillingMode = 'per_order' | 'monthly';
export type Direction = 'receivable' | 'payable';
export const billingModes = [
  { value: 'per_order', label: '건별 결제' },
  { value: 'monthly', label: '월별 결제' },
];
export const directions = [
  { value: 'receivable', label: '업주 청구 · 매출' },
  { value: 'payable', label: '기사 지급 · 매입' },
];
export interface Invoice {
  id: string;
  number: string;
  partnerId: string;
  partnerName: string;
  direction: Direction;
  currency: Currency;
  mode: BillingMode;
  period: string;
  dueDate: string;
  total: number;
  paid: number;
  status: 'issued' | 'void';
  memo: string;
  createdAt: string;
  lastMutation: string;
}
export interface InvoiceLine {
  calculation?: string;
  id: string;
  invoiceId: string;
  orderId: string;
  reference: string;
  amount: number;
}
export interface Payment {
  id: string;
  invoiceId: string;
  amount: number;
  method: string;
  reference: string;
  status: 'pending' | 'confirmed' | 'rejected';
  memo: string;
  createdAt: string;
  confirmedAt: string | null;
}
export interface BillingData {
  invoices: Invoice[];
  preference: BillingMode;
  totalCount: number;
}
export interface InvoiceDetail {
  offsets?: {id:string;amount:number;period:string;businessDate:string;reference:string;reason:string;actorName:string;voucherNumber:string}[];
  vouchers?: Pick<import('./ledger').Voucher,'id'|'number'|'kind'|'direction'|'amount'|'settled'|'period'>[];
  adjustments?: Pick<import('./remeasurements/types').WeightAdjustment,'id'|'orderId'|'reference'|'currency'|'amount'|'settled'|'period'>[];
  invoice: Invoice;
  lines: InvoiceLine[];
  payments: Payment[];
  events: {
    id: string;
    action: string;
    detail: string;
    actorName: string;
    createdAt: string;
  }[];
}
export interface FinanceRow {
  supplierCost?: number;
  supplierPaid?: number;
  supplierPayable?: number;
  adjustmentRevenue?: number;
  refundDue?: number;
  refunded?: number;
  currency: Currency;
  revenue: number;
  purchase: number;
  collected: number;
  disbursed: number;
  receivable: number;
  payable: number;
  overdueReceivable: number;
  overduePayable: number;
}
export function billingMode(value: unknown): BillingMode {
  ensure(
    value === 'per_order' || value === 'monthly',
    '건별 또는 월별 결제를 선택하세요.',
  );
  return value;
}
export function direction(value: unknown): Direction {
  ensure(
    value === 'receivable' || value === 'payable',
    '청구 또는 지급을 선택하세요.',
  );
  return value;
}
export function billingPeriod(value: unknown) {
  const result = text(value, '정산월', 7);
  ensure(
    /^20\d{2}-(0[1-9]|1[0-2])$/.test(result),
    '정산월을 YYYY-MM 형식으로 입력하세요.',
  );
  return result;
}
export function billingDate(value: unknown) {
  const result = text(value, '결제 기한', 10);
  const parsed = new Date(`${result}T00:00:00Z`);
  ensure(
    /^20\d{2}-\d{2}-\d{2}$/.test(result) &&
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === result,
    '올바른 결제 기한을 입력하세요.',
  );
  return result;
}
export function billingToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(
    new Date(),
  );
}
export function invoiceStatus(invoice: Invoice) {
  return invoice.status === 'void'
    ? '취소'
    : invoice.paid >= invoice.total
      ? '완료'
      : invoice.paid > 0
        ? '부분 결제'
        : '미결제';
}
