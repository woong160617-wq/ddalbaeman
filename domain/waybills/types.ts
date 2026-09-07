export const stickerSizes = {
  compact: { width: 80, height: 130, label: '80 × 130mm' },
  standard: { width: 100, height: 150, label: '100 × 150mm' },
} as const;
export type StickerSize = keyof typeof stickerSizes;
export type StickerCopy = 'customer' | 'driver' | 'cargo';
export interface WaybillFields {
  senderName: string;
  senderAddress: string;
  senderPhone: string;
  recipientName: string;
  recipientAddress: string;
  recipientPhone: string;
  goods: string;
  quantity: number;
  unit: string;
}
export interface WaybillDetail {
  orderId: string;
  reference: string;
  qrToken: string;
  boxes: number;
  weight: number;
  flightCode: string;
  route: string;
  hubName: string;
  fields: WaybillFields;
  revision: string;
  lastMutation: string;
  canEdit: boolean;
  legacy: boolean;
  issuedAt: string;
  status: string;
  history: {
    id: string;
    actorName: string;
    createdAt: string;
    reason: string;
  }[];
}
export interface GuestTracking {
  reference: string;
  recipient: string;
  status: string;
  boxes: number;
  pickedCount: number;
  receivedCount: number;
  deliveredCount: number; confirmedCount:number; remainingCount:number;
  flight: string;
  route: string;
  master: string;
  signed: boolean;
  timeline: { label: string; at: string; count?: number }[];
  warnings: string[];
  checkedAt: string;
}
export function trackingUrl(origin: string, token: string, parcel?: number) {
  const url = new URL('/track', origin);
  url.searchParams.set('code', token);
  if (parcel) url.searchParams.set('scan', `DBM:${token}:${parcel}`);
  return url.href;
}
