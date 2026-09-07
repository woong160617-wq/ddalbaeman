import type { StickerSize } from '../waybills/types';
export const hardwareAdapters = {
  browser: '시스템 인쇄',
  vendor_app: '제조사 앱 · PNG',
  zpl_serial: 'ZPL · 직렬/USB 가상 포트',
  zpl_ble: 'ZPL · Bluetooth LE',
  manual: '저울 수동 입력',
  serial_ascii: '저울 · 직렬 텍스트',
  ble_ascii: '저울 · Bluetooth LE 텍스트',
} as const;
export type HardwareAdapter = keyof typeof hardwareAdapters;
export interface HardwareConfig {
  size: StickerSize;
  baudRate: number;
  service: string;
  characteristic: string;
  chunkSize: number;
  delayMs: number;
  writeMode: 'response' | 'without_response';
  protocol: 'weight_unit' | 'stable_csv';
  unit: 'kg' | 'g';
  compatible: boolean;
}
export interface HardwareProfile {
  id: string;
  ownerId: string;
  kind: 'printer' | 'scale';
  name: string;
  manufacturer: string;
  model: string;
  adapter: HardwareAdapter;
  config: HardwareConfig;
  revision: string;
  active: number;
  updatedAt: string;
}
export const defaultHardwareConfig: HardwareConfig = {
  size: 'compact',
  baudRate: 9600,
  service: '',
  characteristic: '',
  chunkSize: 20,
  delayMs: 15,
  writeMode: 'response',
  protocol: 'stable_csv',
  unit: 'kg',
  compatible: false,
};
export interface HardwareReading {
  raw: string;
  grams: number;
  stable: boolean;
  unit: 'kg' | 'g';
}
export interface PrintJob {
  id: string;
  orderId: string;
  profileId: string;
  profileRevision: string;
  status: 'prepared' | 'sent' | 'uncertain' | 'confirmed';
  revision: string;
  reference: string;
  copies: number;
  createdAt: string;
  updatedAt: string;
  note: string;
}
