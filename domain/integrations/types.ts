export const externalStages = [
  { value: 'departed', label: '출발 통보' },
  { value: 'arrived', label: '도착 통보' },
  { value: 'customs_released', label: '통관 완료 통보' },
  { value: 'out_for_delivery', label: '배송 출발 통보' },
  { value: 'delivered', label: '배송 완료 통보 · 수취 확인 별도' },
  { value: 'exception', label: '운송 특이사항 통보' },
] as const;
export type ExternalStage = (typeof externalStages)[number]['value'];
export const externalStageLabel = (stage: string) =>
  externalStages.find((s) => s.value === stage)?.label || stage;
export interface IntegrationProvider {
  id: string;
  name: string;
  kind: 'airline' | 'delivery' | 'consol';
  adapter: 'manual_file_v1';
  codes: { code: string; stage: ExternalStage }[];
  revision: string;
  active: number;
  updatedAt: string;
}
export interface ExternalInput {
  externalId: string;
  refType: 'order' | 'master';
  reference: string;
  code: string;
  occurredAt: string;
  location: string;
  note: string;
}
export interface ExternalEvent extends ExternalInput {
  id: string;
  providerId: string;
  providerName: string;
  providerRevision: string;
  stage: ExternalStage;
  source: 'manual' | 'file';
  status: 'pending' | 'applied' | 'failed' | 'dismissed';
  targetId: string;
  error: string;
  attempts: number;
  revision: string;
  createdAt: string;
  updatedAt: string;
}
export interface ExternalNotice {
  id: string;
  eventId: string;
  merchantId: string;
  merchantName: string;
  providerName: string;
  reference: string;
  stage: ExternalStage;
  occurredAt: string;
  location: string;
  note: string;
  readAt: string;
  externalStatus: 'pending' | 'reported_sent';
  channel: string;
  receipt: string;
  withdrawn: number;
  revision: string;
  createdAt: string;
}
export const externalColumns = [
  '이벤트 ID / Event ID',
  '연결 종류 / order or master',
  '운송장·마스터 / Reference',
  '운송사 코드 / Status code',
  '발생시간 ISO / Occurred at',
  '위치 / Location',
  '안내 / Note',
];
