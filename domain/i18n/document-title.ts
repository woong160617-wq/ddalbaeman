import type { Messages } from './locales';

const titles = [
  '딸배맨 · QR 특송 오더',
  '배송 조회 · 딸배맨',
  '딸배맨 기사 · 모바일 업무',
  '딸배맨 업주 · 출고 관리',
  '딸배맨 업주 앱',
  '정산 산출서 · 딸배맨',
  '정산 명세서 · 딸배맨',
  '상업송장 · 딸배맨',
  '입고 실측·차액 내역서 · 딸배맨',
];

export function translateDocumentTitle(
  current: string,
  previous: Messages,
  next: Messages,
) {
  const source = titles.find(
    (key) => current === key || current === previous[key],
  );
  return source ? (next[source] ?? source) : current;
}
