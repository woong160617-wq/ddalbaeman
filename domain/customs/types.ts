import type { Currency } from '../money';
import type {
  PackingDocument,
  PackingItem,
  PackingTotals,
} from '../packing/types';
export const airIncoterms = [
  'EXW',
  'FCA',
  'CPT',
  'CIP',
  'DAP',
  'DPU',
  'DDP',
] as const;
export interface CustomsParty {
  name: string;
  address: string;
  phone: string;
  country: string;
  postalCode: string;
  taxId: string;
}
export interface CustomsValue {
  exportCode?: string;
  importCode?: string;
  line: number;
  unitValue: string;
  origin: string;
  hsCode: string;
}
export interface CustomsInput {
  invoiceNo: string;
  invoiceDate: string;
  kind: 'commercial' | 'proforma';
  currency: Currency;
  exportReason: string;
  incoterm: string;
  incotermPlace: string;
  paymentTerms: string;
  shipper: CustomsParty;
  consignee: CustomsParty;
  importer: CustomsParty;
  importerSame: boolean;
  freight: number;
  insurance: number;
  other: number;
  declaredBy: string;
  note: string;
  values: CustomsValue[];
}
export interface CustomsDraft {
  orderId: string;
  packingId: string;
  revision: string;
  input: CustomsInput;
  updatedName: string;
  updatedAt: string;
}
export interface CustomsLine extends PackingItem {
  unitValue: string;
  amount: number;
}
export interface CustomsSnapshot {
  version: 'DBM-CUSTOMS-1';
  documentId: string;
  orderId: string;
  reference: string;
  merchantId: string;
  packingId: string;
  input: CustomsInput;
  items: CustomsLine[];
  packing: PackingDocument;
  totals: PackingTotals;
  goodsTotal: number;
  freight: number;
  insurance: number;
  other: number;
  total: number;
  flight: {
    id: string;
    code: string;
    origin: string;
    destination: string;
    departureAt: string;
    timezone: string;
    masterNumber: string;
  } | null;
  createdAt: string;
  createdName: string;
}
export interface CustomsRecord {
  id: string;
  orderId: string;
  merchantId: string;
  invoiceNo: string;
  packingId: string;
  draftRevision: string;
  currency: Currency;
  total: number;
  createdAt: string;
  createdName: string;
}
