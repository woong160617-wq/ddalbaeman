import { ensure, number } from './validation';
export const currencies = {
  KRW: { name: '원', label: 'KRW · 대한민국 원', digits: 0 },
  CNY: { name: '위안', label: 'CNY · 중국 위안', digits: 2 },
  USD: { name: '달러', label: 'USD · 미국 달러', digits: 2 },
  VND: { name: '동', label: 'VND · 베트남 동', digits: 0 },
} as const;
export type Currency = keyof typeof currencies;
export const currencyOptions = Object.entries(currencies).map(
  ([value, item]) => ({ value, label: item.label }),
);
export function parseCurrency(value: unknown): Currency {
  ensure(
    typeof value === 'string' && Object.hasOwn(currencies, value),
    '지원하는 통화를 선택하세요.',
  );
  return value as Currency;
}
export function toMinorUnits(amount: unknown, currency: Currency) {
  const digits = currencies[parseCurrency(currency)].digits;
  const value = number(amount, '금액', 0, 1e12 / 10 ** digits, digits === 0);
  const scaled = value * 10 ** digits;
  ensure(
    Math.abs(scaled - Math.round(scaled)) < 0.0001,
    `${currencies[currency].name} 금액은 소수 ${digits}자리까지 입력하세요.`,
  );
  return Math.round(scaled);
}
export function majorAmount(minor: number, currency: Currency = 'KRW') {
  return minor / 10 ** currencies[currency].digits;
}
export function formatMoney(
  minor: number,
  currency: Currency = 'KRW',
  locale = 'ko-KR',
) {
  if (minor === null || minor === undefined) return '—';
  const { digits, name } = currencies[currency];
  if (locale !== 'ko' && locale !== 'ko-KR')
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(majorAmount(minor, currency));
  return `${majorAmount(minor, currency).toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}${name}`;
}
