import { ensure, text, uuid } from '../validation';
import type { Flight } from '../flights';
import type { MoveInput } from './types';
export function orderSelection(raw: unknown) {
  ensure(
    Array.isArray(raw) && raw.length > 0 && raw.length <= 100,
    '오더 1~100건을 선택하세요.',
  );
  const ids = raw.map(uuid).sort();
  ensure(new Set(ids).size === ids.length, '오더가 중복되었습니다.');
  return ids;
}
export function consolInput(data: Record<string, unknown>) {
  return {
    flightId: uuid(data.flightId),
    number: text(data.number, '콘솔 번호', 60).normalize('NFKC').toUpperCase(),
    provider: text(data.provider, '콘솔사·담당 업체', 120),
    note: text(data.note || '', '메모', 1000, false),
  };
}
export function moveInput(data: Record<string, unknown>): MoveInput {
  ensure(
    data.offloadConfirmed === true,
    '선택 화물이 원항편에 탑재되지 않았거나 하기되어 출발지에 있는지 확인하세요.',
  );
  const sourceFlightId = uuid(data.sourceFlightId),
    targetFlightId = uuid(data.targetFlightId);
  ensure(sourceFlightId !== targetFlightId, '다른 항편을 선택하세요.');
  return {
    sourceFlightId,
    targetFlightId,
    orderIds: orderSelection(data.orderIds),
    reason: text(data.reason, '이월 사유', 1000),
    offloadConfirmed: true,
  };
}
export function validateRoute(source: Flight, target: Flight, at: string) {
  ensure(
    source.id !== target.id &&
      source.origin === target.origin &&
      source.destination === target.destination &&
      source.hubId === target.hubId,
    '같은 출발·도착 공항과 입고지의 다른 항편만 선택하세요.',
    409,
  );
  ensure(
    target.status === 'open' &&
      target.cutoffAt > at &&
      target.departureAt > source.departureAt,
    '이후에 출발하며 접수 마감 전인 항편을 선택하세요.',
    409,
  );
}
