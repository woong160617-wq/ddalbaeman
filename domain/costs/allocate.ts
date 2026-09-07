import { ensure } from '../validation';
import type {
  AllocationMethod,
  AllocationTarget,
  CostAllocation,
} from './types';
export function allocateCost(
  amount: number,
  method: AllocationMethod,
  targets: AllocationTarget[],
): CostAllocation[] {
  ensure(
    Number.isSafeInteger(amount) && amount > 0 && amount <= 1e12,
    '원가 금액 한도를 확인하세요.',
  );
  if (method === 'unallocated')
    return [
      {
        position: 0,
        orderId: null,
        merchantId: null,
        merchantName: '미배부 항편 원가',
        reference: '항편 공통',
        basis: 1,
        amount,
      },
    ];
  ensure(
    targets.length > 0 && targets.length <= 1000,
    '배부할 오더 1~1,000건을 선택하세요.',
  );
  ensure(
    method !== 'direct' || targets.length === 1,
    '직접 원가는 오더 한 건만 가능합니다.',
  );
  const sorted = [...targets].sort((a, b) =>
    a.orderId < b.orderId ? -1 : a.orderId > b.orderId ? 1 : 0,
  );
  ensure(
    new Set(sorted.map((t) => t.orderId)).size === sorted.length,
    '배부 대상이 중복되었습니다.',
  );
  const weights = sorted.map((t) =>
    method === 'weight'
      ? Math.round(t.weight * 100)
      : method === 'boxes'
        ? t.boxes
        : 1,
  );
  ensure(
    weights.every((w) => Number.isSafeInteger(w) && w > 0),
    '배부 중량·박스 수를 확인하세요.',
  );
  const total = weights.reduce((s, w) => s + BigInt(w), BigInt(0));
  const divided = weights.map((w) => ({
    share: (BigInt(amount) * BigInt(w)) / total,
    remainder: (BigInt(amount) * BigInt(w)) % total,
  }));
  const left = Number(
    BigInt(amount) - divided.reduce((s, d) => s + d.share, BigInt(0)),
  );
  // Largest remainder: preserve every minor currency unit with stable ID tie-breaking.
  const ranks = divided
    .map((d, i) => ({ ...d, i }))
    .sort((a, b) =>
      a.remainder > b.remainder
        ? -1
        : a.remainder < b.remainder
          ? 1
          : a.i - b.i,
    );
  for (let i = 0; i < left; i++) divided[ranks[i].i].share++;
  return sorted.map((t, i) => ({
    position: i,
    orderId: t.orderId,
    merchantId: t.merchantId,
    merchantName: t.merchantName,
    reference: t.reference,
    basis: method === 'weight' ? weights[i] / 100 : weights[i],
    amount: Number(divided[i].share),
  }));
}
