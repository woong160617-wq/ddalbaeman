export const claimKinds = [
  { value: 'damage', label: '파손' },
  { value: 'loss', label: '분실' },
  { value: 'return', label: '반송' },
];
export const claimStatuses = [
  { value: 'open', label: '접수' },
  { value: 'investigating', label: '조사 중' },
  { value: 'resolved', label: '처리 완료' },
  { value: 'rejected', label: '반려' },
];
export const claimResolutions = [
  { value: 'none', label: '보상 없음' },
  { value: 'compensation', label: '보상 지급 기록' },
  { value: 'replacement', label: '재배송 오더 연결' },
  { value: 'returned', label: '반송 확인' },
];
export interface ShipmentClaim {
  id: string;
  orderId: string;
  reference: string;
  merchantId: string;
  kind: string;
  parcels: string;
  description: string;
  status: string;
  assignedTo: string | null;
  dueAt: string;
  resolution: string;
  amount: number;
  currency: import('./money').Currency;
  replacementOrderId: string;
  transactionRef: string;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface ClaimDetail {
  claim: ShipmentClaim;
  events: {
    id: string;
    action: string;
    note: string;
    actorName: string;
    payload: string;
    createdAt: string;
  }[];
  files: { id: string; filename: string; size: number }[];
}
