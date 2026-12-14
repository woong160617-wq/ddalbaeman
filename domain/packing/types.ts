export const packingVersion = 'DBM-PACKING-1';
export const packingUnits = ['PCS', 'SET', 'PAIR', 'KG', 'M'] as const;
export type PackingUnit = (typeof packingUnits)[number];
export interface PackingBox {
  parcel: number;
  grossGrams: number;
  netGrams: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}
export interface PackingItem {
  line: number;
  parcel: number;
  sku: string;
  description: string;
  quantityMilli: number;
  unit: PackingUnit;
  origin: string;
  hsCode: string;
  material: string;
  brand: string;
  remark: string;
}
export interface VendorTrade {
  from: string;
  to: string;
  currency: import('../money').Currency;
  invoiceNo: string;
  invoiceDate: string;
  incoterm: string;
  place: string;
  seller: string;
  sellerAddress: string;
  prices: string[];
}
export interface PackingDocument {
  trade?: VendorTrade;
  localVendor?: boolean;
  version: typeof packingVersion;
  orderId: string;
  reference: string;
  boxes: PackingBox[];
  items: PackingItem[];
}
export interface PackingTotals {
  boxCount: number;
  itemCount: number;
  grossGrams: number;
  netGrams: number;
  volumeMm3: number;
  units: Record<string, number>;
}
export interface PackingRevision extends PackingTotals {
  id: string;
  orderId: string;
  sourceName: string;
  sourceSize: number;
  createdAt: string;
  actorName: string;
  reason: string;
}
export interface PackingDetail {
  current: PackingRevision | null;
  document: PackingDocument | null;
  history: PackingRevision[];
  canEdit: boolean;
  warnings: string[];
}
export interface PackingRow {
  id: string;
  reference: string;
  merchantId: string;
  merchantName: string;
  customerName: string;
  boxes: number;
  weight: number;
  status: string;
  flightId: string | null;
  flightCode: string;
  revision: string | null;
  updatedAt: string | null;
  grossGrams: number | null;
  itemCount: number | null;
}
export interface PackingExportSelection {
  consolId?: string;
  consolRevision?: string;
  flightId: string;
  scope: 'flight' | 'selected';
  orderIds: string[];
}
export interface PackingExportPreview {
  selection: PackingExportSelection;
  rows: (PackingRow & { lastMutation: string })[];
  flightRevision: string;
  masterNumber: string;
  missing: string[];
  warnings: string[];
  totals: PackingTotals;
  canExport: boolean;
  limits: string[];
}
export interface PackingExportRecord {
  id: string;
  flightId: string | null;
  flightCode: string;
  masterNumber: string;
  scope: string;
  orderCount: number;
  boxCount: number;
  itemCount: number;
  grossGrams: number;
  netGrams: number;
  volumeMm3: number;
  actorName: string;
  createdAt: string;
  filename: string;
}
