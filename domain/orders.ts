import type { Order, Status } from './types';
export const statusLabels: Record<Status, string> = {
  pending: '배차 대기',
  assigned: '배차 완료',
  picked_up: '운송 중',
  arrived: '입고 대기',
  received: '입고 완료',
  issue: '확인 필요',
  cancelled: '취소',
};
export const statusColors: Record<Status, string> = {
  pending: 'orange',
  assigned: 'blue',
  picked_up: 'blue',
  arrived: 'purple',
  received: 'green',
  issue: 'red',
  cancelled: 'gray',
};
export const activeStatuses: Status[] = [
  'assigned',
  'picked_up',
  'arrived',
  'issue',
];
export function isLate(
  order: Pick<Order, 'deadline' | 'status'>,
  now = Date.now(),
) {
  return (
    !['received', 'cancelled'].includes(order.status) &&
    new Date(order.deadline).getTime() < now
  );
}
export function deadlineLabel(deadline: string, now = Date.now()) {
  const mins = Math.round((new Date(deadline).getTime() - now) / 60000);
  return mins < 0
    ? `${Math.abs(mins) < 60 ? Math.abs(mins) + '분' : Math.floor(Math.abs(mins) / 60) + '시간'} 경과`
    : mins < 60
      ? `${mins}분 남음`
      : `${Math.floor(mins / 60)}시간 ${mins % 60}분 남음`;
}
export function formatTime(
  value: string,
  zone = 'Asia/Seoul',
  locale = 'ko-KR',
) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}
export function localInput(value: string, zone = 'Asia/Seoul') {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
  return parts.replace(' ', 'T');
}
export function toUtc(value: string, zone = 'Asia/Seoul') {
  return new Date(
    `${value}:00${zone === 'Asia/Shanghai' ? '+08:00' : zone === 'Asia/Ho_Chi_Minh' ? '+07:00' : '+09:00'}`,
  ).toISOString();
}
export function parseQr(input: string): { token: string; parcel: number } {
  let raw = input.trim();
  if (/^https?:\/\//i.test(raw)) {
    const url = new URL(raw);
    raw = url.searchParams.get('scan') || '';
  }
  const match = /^DBM:([a-f0-9-]{36}):(\d{1,3})$/.exec(raw);
  if (!match || Number(match[2]) < 1)
    throw new Error('딸배맨 박스 QR 코드가 아닙니다.');
  return { token: match[1], parcel: Number(match[2]) };
}
export function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
