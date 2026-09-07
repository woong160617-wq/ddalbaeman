export const bulkColumns = [
  '참조번호 / 参考号',
  '수취인 / 收件人',
  '수취인 전화 / 收件电话',
  '수취인 주소 / 收件地址',
  '픽업 주소 / 提货地址',
  '픽업 전화 / 提货电话',
  '품명 / 品名',
  '박스 / 箱数',
  '총중량 kg / 总重',
  '통화 / 币种',
  '픽업 준비 UTC / 提货时间',
  '요청사항 / 备注',
  '규격 JSON / 箱规',
];
export interface BulkRow {
  id: string;
  rowNumber: number;
  externalRef: string;
  orderId: string;
  currency: string;
  amount: number;
  status: 'valid' | 'invalid' | 'done' | 'failed';
  error: string;
}
export interface BulkDetail {
  batch: { id: string; filename: string; createdAt: string; flightId: string; mappingSnapshot: string };
  rows: BulkRow[];
}
