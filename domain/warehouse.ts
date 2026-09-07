export interface WarehouseBin {
  id: string;
  hubId: string;
  code: string;
  name: string;
  qrToken: string;
  active: number;
  revision: string;
  boxes: number;
  openCount: string | null;
}
export interface InventoryRow {
  orderId: string;
  reference: string;
  merchantName: string;
  parcel: number;
  binId: string;
  binCode: string;
  placedAt: string;
  flightCode: string | null;
  flightStatus: string | null;
  delivered: number;
  revision: string;
}
export interface Stocktake {
  id: string;
  binId: string;
  binCode: string;
  status: string;
  note: string;
  createdName: string;
  createdAt: string;
  closedName: string;
  closedAt: string;
  closeNote: string;
  expected: number;
  seen: number;
  missing: number;
  unexpected: number;
}
export interface StocktakeItem {
  id: string;
  orderId: string;
  reference: string;
  parcel: number;
  expected: number;
  seen: number;
  seenBy: string;
  seenAt: string;
}
export function binQr(token: string) {
  return 'DDALBAE:BIN:' + token;
}
