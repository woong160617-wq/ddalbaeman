import { ensure, text } from '../validation';
import {
  externalStages,
  type ExternalInput,
  type IntegrationProvider,
} from './types';
export function providerCodes(value: unknown): IntegrationProvider['codes'] {
  ensure(
    Array.isArray(value) && value.length > 0 && value.length <= 50,
    '운송사 상태 코드는 1~50개입니다.',
  );
  const codes = value.map((c) => {
    const code = text(c?.code, '상태 코드', 40).normalize('NFKC').toUpperCase(),
      stage = c?.stage;
    ensure(
      externalStages.some((s) => s.value === stage),
      '지원하는 운송 단계를 선택하세요.',
    );
    return { code, stage };
  });
  ensure(
    new Set(codes.map((c) => c.code)).size === codes.length,
    '운송사 상태 코드가 중복됩니다.',
  );
  return codes;
}
export function externalInput(
  value: unknown,
  clock = Date.now(),
): ExternalInput {
  ensure(
    value && typeof value === 'object' && !Array.isArray(value),
    '운송 이벤트를 확인하세요.',
  );
  const v = value as Record<string, unknown>,
    raw = text(v.occurredAt, '발생시간', 40),
    match =
      /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(
        raw,
      );
  ensure(match, '발생시간은 시간대가 포함된 ISO 텍스트로 입력하세요.');
  const wall = match[1] + 'T' + match[2],
    check = new Date(wall + 'Z');
  ensure(
    Number.isFinite(check.getTime()) &&
      check.toISOString().slice(0, 19) === wall,
    '존재하는 날짜와 시간을 입력하세요.',
  );
  const date = new Date(raw);
  ensure(
    Number.isFinite(date.getTime()) && date.getTime() <= clock + 300000,
    '발생시간이 현재보다 5분 이상 미래입니다.',
  );
  ensure(
    v.refType === 'order' || v.refType === 'master',
    '연결 종류는 order 또는 master입니다.',
  );
  return {
    externalId: text(v.externalId, '이벤트 ID', 100).normalize('NFKC'),
    refType: v.refType,
    reference: text(v.reference, '운송장·마스터', 100)
      .normalize('NFKC')
      .toUpperCase(),
    code: text(v.code, '상태 코드', 40).normalize('NFKC').toUpperCase(),
    occurredAt: date.toISOString(),
    location: text(v.location || '', '위치', 100, false),
    note: text(v.note || '', '안내', 300, false),
  };
}
export function normalizeExternal(
  input: ExternalInput,
  provider: IntegrationProvider,
) {
  const stage = provider.codes.find((c) => c.code === input.code)?.stage;
  ensure(stage, '운송사 설정에 없는 상태 코드입니다.');
  ensure(
    input.refType === 'order' ||
      !['delivered', 'out_for_delivery'].includes(stage),
    '배송 단계 통보는 개별 운송장에 등록하세요.',
  );
  return { ...input, stage };
}
