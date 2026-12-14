import type { Order } from './types';
import type { PackingBox } from './packing/types';

type Manifest = Pick<
  Order,
  'id' | 'boxes' | 'pickedCount' | 'receivedCount' | 'status' | 'weight'
>;
export type Scan = { stage: string; parcel: number };
export type PackingSnapshot = {
  orderId: string;
  boxes: Pick<PackingBox, 'parcel' | 'grossGrams'>[];
  grossGrams: number;
};

// Each snapshot belongs to one order. Scan order and retries must not change custody.
export function reconcileHandover(
  order: Manifest,
  scans: Scan[],
  packing?: PackingSnapshot | null,
) {
  const { boxes, pickedCount, receivedCount, status } = order;
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= boxes;
  const review = { state: 'review' } as const;
  if (!Number.isInteger(boxes) || boxes < 1 || boxes > 300) return review;
  const picked = new Set<number>(),
    received = new Set<number>();
  for (const { stage, parcel } of scans) {
    if (!valid(parcel)) return review;
    if (stage === 'pickup') picked.add(parcel);
    else if (stage === 'receive') received.add(parcel);
    else return review;
  }
  if (
    picked.size !== pickedCount ||
    received.size !== receivedCount ||
    (status === 'received') !== (receivedCount === boxes) ||
    (['picked_up', 'arrived'].includes(status) && pickedCount !== boxes) ||
    (status === 'pending' && pickedCount > 0)
  )
    return review;

  const awaitingPickup: number[] = [],
    awaitingReceipt: number[] = [];
  for (let parcel = 1; parcel <= boxes; parcel++) {
    if (received.has(parcel) && !picked.has(parcel)) return review;
    if (!picked.has(parcel)) awaitingPickup.push(parcel);
    else if (!received.has(parcel)) awaitingReceipt.push(parcel);
  }
  return {
    state: 'checked' as const,
    awaitingPickup,
    awaitingReceipt,
    ...(packing !== undefined && {
      packing:
        packing === null
          ? { state: 'missing' as const }
          : comparePacking(order, packing, received),
    }),
  };
}

function comparePacking(
  order: Manifest,
  packing: PackingSnapshot,
  received: Set<number>,
) {
  const invalid = { state: 'review' } as const;
  if (
    packing.orderId !== order.id ||
    !Array.isArray(packing.boxes) ||
    packing.boxes.length !== order.boxes
  )
    return invalid;
  const seen = new Set<number>();
  let total = 0,
    receivedGrams = 0;
  for (const box of packing.boxes) {
    if (!box) return invalid;
    const { parcel, grossGrams } = box;
    if (
      !Number.isInteger(parcel) ||
      parcel < 1 ||
      parcel > order.boxes ||
      seen.has(parcel) ||
      !Number.isSafeInteger(grossGrams) ||
      grossGrams <= 0 ||
      grossGrams > 30000000
    )
      return invalid;
    seen.add(parcel);
    total += grossGrams;
    if (received.has(parcel)) receivedGrams += grossGrams;
  }
  if (total !== packing.grossGrams) return invalid;
  return {
    state: 'checked' as const,
    grossGrams: total,
    receivedGrams,
    differenceGrams: total - Math.round(order.weight * 1000),
  };
}
export type Handover = ReturnType<typeof reconcileHandover>;

// Sorted numbers from reconcileHandover. Keep gaps visible even on long orders.
export function parcelRanges(numbers: number[]) {
  const ranges: string[] = [];
  for (let i = 0; i < numbers.length; i++) {
    const start = numbers[i];
    while (numbers[i + 1] === numbers[i] + 1) i++;
    ranges.push(
      start === numbers[i] ? String(start) : `${start}–${numbers[i]}`,
    );
  }
  return ranges.join(', ');
}
