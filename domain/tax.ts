import { billingPeriod } from './billing';
import { ensure } from './validation';
export const regimes = {
  'KR-CORP': {
    label: '한국 · 법인 분기 신고',
    unit: 'KRW',
    link: 'https://t.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7693&mi=2272',
  },
  'KR-HALF': {
    label: '한국 · 일반 반기 신고',
    unit: 'KRW',
    link: 'https://t.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7693&mi=2272',
  },
  'CN-Q': {
    label: '중국 · 분기 신고 대상',
    unit: 'CNY',
    link: 'https://tianjin.chinatax.gov.cn/11200000000/0300/030005/20260212160216850.shtml',
  },
  'CN-M': {
    label: '중국 · 월 신고 대상',
    unit: 'CNY',
    link: 'https://tianjin.chinatax.gov.cn/11200000000/0300/030005/20260212160216850.shtml',
  },
  'US-CA': {
    label: '미국 캘리포니아 · 일반 분기',
    unit: 'USD',
    link: 'https://cdtfa.ca.gov/taxes-and-fees/sales-use-tax-returns-filing-dates.htm',
  },
  'US-NY': {
    label: '미국 뉴욕 · 일반 분기',
    unit: 'USD',
    link: 'https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/filing_requirements_for_sales_and_use_tax_returns.htm',
  },
} as const;
export type Regime = keyof typeof regimes;
export function taxWindow(month: string, regime: Regime, monthly: boolean) {
  ensure(Object.hasOwn(regimes, regime), '신고 유형을 확인하세요.');
  const [y, m] = billingPeriod(month).split('-').map(Number);
  const start = m - 1,
    step = monthly || regime === 'CN-M' ? 1 : regime === 'KR-HALF' ? 6 : 3;
  const anchor = regime === 'US-NY' && !monthly ? 2 : 0;
  const offset = Math.floor((start - anchor) / step) * step + anchor;
  const date = (n: number, d: number) =>
    new Date(Date.UTC(y, n, d)).toISOString().slice(0, 10);
  const periods = Array.from({ length: step }, (_, i) =>
    date(offset + i, 1).slice(0, 7),
  );
  const end = offset + step;
  return {
    periods,
    from: date(offset, 1),
    through: date(end, 0),
    due: monthly
      ? regime.startsWith('KR')
        ? date(end, 10)
        : ''
      : regime === 'US-CA'
        ? date(end + 1, 0)
        : date(
            end,
            regime === 'US-NY' ? 20 : regime.startsWith('CN') ? 15 : 25,
          ),
  };
}
export function balanceDue(output: number, credit: number, prepaid: number) {
  ensure(
    [output, credit, prepaid].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e14,
    ),
    '세액을 확인하세요.',
  );
  return output - credit - prepaid;
}
