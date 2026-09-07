export type MappingKind = 'order_import' | 'packing_export';
export interface ImportSpec {
  sheetName: string;
  headerRow: number;
  headers: string[];
  columns: { index: number; constant: string }[];
  timezone: 'Asia/Seoul' | 'Asia/Shanghai' | 'Asia/Ho_Chi_Minh';
  timeMode: 'iso' | 'local';
}
export const exportFields = [
  '항편 / Flight',
  '마스터 / MAWB',
  '운송장 / HAWB',
  '업체 / Shipper',
  '수취인 / Consignee',
  '박스번호 / Carton',
  '품번 / SKU',
  '품명 / Description',
  '수량 / Quantity',
  '단위 / Unit',
  '원산지 / Origin',
  'HS코드 / HS Code',
  '재질 / Material',
  '브랜드 / Brand',
  '비고 / Remark',
];
export interface ExportSpec {
  columns: { index: number; header: string }[];
}
export interface MappingProfile {
  id: string;
  ownerId: string;
  kind: MappingKind;
  name: string;
  revision: string;
  active: number;
  spec: ImportSpec | ExportSpec;
  updatedAt: string;
  actorName: string;
}
export interface WorkbookInspection {
  sheets: string[];
  sheetName: string;
  headerRow: number;
  headers: string[];
  samples: unknown[][];
  count: number;
}
