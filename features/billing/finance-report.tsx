'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Download,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
} from 'lucide-react';
import { Choice, Feedback } from '@/components/shared/controls';
import { billingToday, type FinanceRow } from '@/domain/billing';
import {
  currencies,
  currencyOptions,
  formatMoney,
  majorAmount,
  type Currency,
} from '@/domain/money';
import { csvCell } from '@/domain/orders';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { RetryRead } from '@/components/shared/retry-read';
interface Report {
  period: string;
  today: string;
  rows: FinanceRow[];
  trend: {
    period: string;
    currency: Currency;
    revenue: number;
    purchase: number;
  }[];
}
function exportReport(report: Report) {
  const rows = [
    [
      '정산월',
      '통화',
      '확정 매출',
      '기사·공급처 매입',
      '차액',
      '당월 입금확인',
      '당월 지급확인',
      '전체 미수금',
      '전체 미지급금',
      '기한경과 미수',
      '기한경과 미지급',
      '실측 차액 매출 반영',
      '전체 실측 환급 대기',
      '당월 실측 환급 확인',
      '당월 공급처 원가',
      '당월 공급처 지급 확인',
      '전체 공급처 미지급금',
    ],
    ...report.rows.map((r) => [
      report.period,
      r.currency,
      ...[
        r.revenue,
        r.purchase,
        r.revenue - r.purchase,
        r.collected,
        r.disbursed,
        r.receivable,
        r.payable,
        r.overdueReceivable,
        r.overduePayable,
        r.adjustmentRevenue || 0,
        r.refundDue || 0,
        r.refunded || 0,
        r.supplierCost || 0,
        r.supplierPaid || 0,
        r.supplierPayable || 0,
      ].map((v) => majorAmount(v, r.currency)),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `매출매입-${report.period}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function FinanceReport() {
  const { t: tr, locale } = useAppLocale();
  const [period, setPeriod] = useState(billingToday().slice(0, 7)),
    [currency, setCurrency] = useState<Currency>('KRW');
  const { data, error, loading, refresh } = useBillingResource<Report>(
    `/api/billing/report?${new URLSearchParams({ period })}`,
  );
  const row = data?.rows.find((r) => r.currency === currency);
  const trend = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(`${period}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - 5 + i);
    const month = Number.isNaN(date.getTime())
      ? ''
      : date.toISOString().slice(0, 7);
    return (
      data?.trend.find(
        (t) => t.currency === currency && t.period === month,
      ) || { period: month, revenue: 0, purchase: 0 }
    );
  });
  const max = Math.max(1, ...trend.flatMap((t) => [t.revenue, t.purchase]));
  return (
    <section className="billing-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('매출 · 매입 통계')}</p>
          <h1>{tr('매출·매입 통계')}</h1>
          <p>
            {tr('통화별 거래 실적과 받아야 할 돈, 지급할 돈을 확인하세요.')}
          </p>
        </div>
        <button
          className="btn secondary"
          disabled={!data}
          onClick={() => data && exportReport(data)}
        >
          <Download size={16} />
          {tr('통계 CSV')}
        </button>
      </div>
      <div className="billing-toolbar">
        <label>
          {tr('정산월')}{' '}
          <input
            aria-label={tr('통계 정산월')}
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </label>
        <Choice
          label={tr('통계 통화')}
          value={currency}
          onChange={(v) => setCurrency(v as Currency)}
          items={currencyOptions}
        />
      </div>
      <Feedback error={tr(error)} />
      <RetryRead error={error} loading={loading} retry={refresh} />
      <p className="billing-hint">
        {tr(
          '매출·매입은 선택한 정산월의 유효한 명세서와 귀속월이 같은 확정 공급처 원가 기준입니다. 입금·지급은 한국시간 확인 월 기준이며, 미수·미지급은 전체 기간의 현재 잔액입니다. 실측 차액은 승인월 매출에 증감 반영됩니다. 추가 입금은 입금 확인에, 환급은 지급 확인과 미지급금에 포함됩니다. 차액 전표에는 별도 기한이 없어 기한 경과액에는 포함하지 않습니다. 다른 통화끼리 환산·합산하지 않습니다.',
        )}
      </p>
      {!row ? (
        <output>
          {error
            ? tr('통계를 불러오지 못했습니다.')
            : tr('통계를 계산하고 있습니다…')}
        </output>
      ) : (
        <>
          <div className="finance-cards">
            {[
              { label: tr('확정 매출'), value: row.revenue, icon: TrendingUp },
              {
                label: tr('기사·공급처 매입'),
                value: row.purchase,
                icon: ArrowUpRight,
              },
              {
                label: tr('매출·매입 차액'),
                value: row.revenue - row.purchase,
                icon: Wallet,
              },
              { label: tr('차액률'), value: null, icon: ArrowDownLeft },
            ].map((item) => (
              <div className="finance-card" key={item.label}>
                <span>
                  <item.icon size={18} />
                  {tr(item.label)}
                </span>
                <strong>
                  {item.value === null
                    ? row.revenue
                      ? `${(((row.revenue - row.purchase) / row.revenue) * 100).toFixed(1)}%`
                      : '—'
                    : formatMoney(item.value, currency, locale)}
                </strong>
                <small>
                  {item.value === null
                    ? tr('차액 ÷ 매출')
                    : tr('선택 정산월 · ') + currency}
                </small>
              </div>
            ))}
          </div>
          <div className="finance-columns">
            <div className="finance-panel">
              <div className="finance-panel-heading">
                <h2>{tr('최근 6개월 실적')}</h2>
                <span>
                  <i className="revenue-key" />
                  {tr('매출')} <i className="purchase-key" />
                  {tr('매입')}
                </span>
              </div>
              <div className="finance-chart">
                {trend.map((t) => (
                  <div className="finance-chart-row" key={t.period}>
                    <strong>{t.period.slice(2)}</strong>
                    <div>
                      <div
                        className="finance-bar revenue"
                        style={{
                          width: `${Math.max(0, (t.revenue / max) * 100)}%`,
                        }}
                      />
                      <div
                        className="finance-bar purchase"
                        style={{ width: `${(t.purchase / max) * 100}%` }}
                      />
                    </div>
                    <span>
                      {formatMoney(t.revenue, currency, locale)}
                      <small>{formatMoney(t.purchase, currency, locale)}</small>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="finance-panel">
              <h2>{tr('입금·지급 현황')}</h2>
              <div className="finance-ledger">
                {[
                  { label: tr('선택 월 입금 확인'), value: row.collected },
                  { label: tr('선택 월 지급 확인'), value: row.disbursed },
                  { label: tr('전체 미수금'), value: row.receivable },
                  { label: tr('전체 미지급금'), value: row.payable },
                  {
                    label: tr('선택 월 공급처 원가'),
                    value: row.supplierCost || 0,
                  },
                  {
                    label: tr('선택 월 공급처 지급 확인'),
                    value: row.supplierPaid || 0,
                  },
                  {
                    label: tr('미지급금 중 공급처 잔액'),
                    value: row.supplierPayable || 0,
                  },
                  {
                    label: tr('미지급금 중 실측 환급 대기'),
                    value: row.refundDue || 0,
                  },
                  {
                    label: tr('선택 월 실측 차액 매출 반영'),
                    value: row.adjustmentRevenue || 0,
                  },
                  {
                    label: tr('선택 월 실측 환급 확인'),
                    value: row.refunded || 0,
                  },
                  {
                    label: tr('기한 경과 미수금'),
                    value: row.overdueReceivable,
                  },
                  {
                    label: tr('기한 경과 미지급금'),
                    value: row.overduePayable,
                  },
                ].map((x) => (
                  <div key={x.label}>
                    <span>{tr(x.label)}</span>
                    <strong>{formatMoney(x.value, currency, locale)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="finance-panel">
            <h2>{tr('전체 통화 비교')}</h2>
            <div className="billing-table-wrap">
              <table className="billing-table">
                <thead>
                  <tr>
                    <th>{tr('통화')}</th>
                    <th>{tr('매출')}</th>
                    <th>{tr('매입')}</th>
                    <th>{tr('차액')}</th>
                    <th>{tr('전체 미수금')}</th>
                    <th>{tr('전체 미지급금')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.rows.map((r) => (
                    <tr key={r.currency}>
                      <th>
                        {r.currency}
                        <small>
                          {currencies[r.currency].label.split(' · ')[1]}
                        </small>
                      </th>
                      <td>{formatMoney(r.revenue, r.currency, locale)}</td>
                      <td>{formatMoney(r.purchase, r.currency, locale)}</td>
                      <td>
                        {formatMoney(
                          r.revenue - r.purchase,
                          r.currency,
                          locale,
                        )}
                      </td>
                      <td>{formatMoney(r.receivable, r.currency, locale)}</td>
                      <td>{formatMoney(r.payable, r.currency, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="billing-hint">
            {tr(
              '차액은 등록한 운송 매출·매입의 차이입니다. 기타 경비·세금·환차손익을 포함한 순이익 또는 세무 신고 자료는 아닙니다. 아직 명세서를 발행하지 않은 오더는 실적에 포함되지 않습니다.',
            )}
          </p>
        </>
      )}
    </section>
  );
}
