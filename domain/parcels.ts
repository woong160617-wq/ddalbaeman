import { ensure } from './validation';
export interface ParcelProgress {
  parcel: number;
  pickedAt: string | null;
  receivedAt: string | null;
  destinationAt: string | null;
  receiptId: string | null;
  confirmedAt: string | null;
}
export interface ParcelReceipt {
  id: string;
  recipientName: string;
  parcels: number[];
  createdAt: string;
}
export function parcelSelection(value: unknown, boxes: number): number[] {
  ensure(
    Array.isArray(value) && value.length > 0 && value.length <= boxes,
    '수령한 박스를 선택하세요.',
  );
  ensure(
    value.every((n) => Number.isInteger(n) && n >= 1 && n <= boxes) &&
      new Set(value).size === value.length,
    '박스 번호가 중복되었거나 범위를 벗어났습니다.',
  );
  return [...value].sort((a, b) => a - b);
}
