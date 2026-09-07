'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { billingToday } from '@/domain/billing';
import {
  currencyOptions,
  formatMoney,
  majorAmount,
  type Currency,
} from '@/domain/money';
import type { ProfitRow } from '@/domain/costs/types';
import { DirectoryPicker } from './shared';
import { downloadCsv } from '@/features/settlement/export';
export interface ProfitData {
  period: string;
  flightId: string;
  rows: ProfitRow[];
}
export const profit = (r: ProfitRow) =>
  r.revenue - r.driverCost - r.supplierCost;
function exportProfit(data: ProfitData) {
  downloadCsv('항편화주손익_' + data.period + '.csv', [
    [
      '항편출발월(항편선택시월무관)',
      data.period,
      '선택항편',
      data.flightId || '전체',
    ],
    [
      '항편',
      '화주',
      '통화',
      '오더수',
      '확정매출(실측차액포함)',
      '확정기사지급액',
      '공급처원가',
      '공급처원가중이월전원가',
      '확정손익',
      '미청구운임(손익제외)',
      '기사미정산액(손익제외)',
      '상태',
    ],
    ...data.rows.map((r) => [
      r.flightCode,
      r.merchantName,
      r.currency,
      r.orderCount,
      ...[
        r.revenue,
        r.driverCost,
        r.supplierCost,
        r.carriedCost || 0,
        profit(r),
        r.unbilledRevenue,
        r.unbilledDriverCost,
      ].map((n) => majorAmount(n, r.currency)),
      r.unallocated
        ? '항편공통미배부'
        : r.foreignCurrency
          ? '복수통화별도표시'
          : '동일통화',
    ]),
  ]);
}
export function ProfitTable({ data }: { data: ProfitData }) {
  const { t: tr, locale } = useAppLocale();
  return (
    <>
      <div className="cost-summary">
        {currencyOptions.map(({ value }) => {
          const currency = value as Currency,
            rows = data.rows.filter((r) => r.currency === currency);
          return (
            <div key={value}>
              <small>
                {value}
                {tr('· 확정 손익 합계')}
              </small>
              <strong>
                {formatMoney(
                  rows.reduce((n, r) => n + profit(r), 0),
                  currency,
                  locale,
                )}
              </strong>
              <small>
                {tr('항편 공통 미배부')}{' '}
                {formatMoney(
                  rows
                    .filter((r) => r.unallocated)
                    .reduce((n, r) => n + r.supplierCost, 0),
                  currency,
                  locale,
                )}
              </small>
            </div>
          );
        })}
      </div>
      <div className="billing-table-wrap">
        <table className="billing-table cost-profit-table">
          <thead>
            <tr>
              <th>{tr('항편 / 화주')}</th>
              <th>{tr('통화')}</th>
              <th>{tr('건수')}</th>
              <th>{tr('확정 매출')}</th>
              <th>{tr('기사 정산 원가')}</th>
              <th>{tr('공급처 원가')}</th>
              <th>{tr('확정 손익')}</th>
              <th>{tr('미청구 운임')}</th>
              <th>{tr('기사 미정산')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.flightId + ':' + r.merchantId + ':' + r.currency}>
                <th>
                  {r.flightCode}
                  <small>{r.merchantName}</small>
                  {r.unallocated && (
                    <small className="cost-warning">
                      {tr('항편 공통 · 미배부')}
                    </small>
                  )}
                  {r.foreignCurrency && (
                    <small className="cost-warning">
                      {tr('다른 통화 내역 있음')}
                    </small>
                  )}
                  {!!r.carriedCost && (
                    <small className="cost-warning">
                      {tr('이월 전 원가')}
                      {formatMoney(r.carriedCost, r.currency, locale)}
                      {tr('포함')}
                    </small>
                  )}
                </th>
                <td>{r.currency}</td>
                <td>{r.orderCount}</td>
                {[
                  r.revenue,
                  r.driverCost,
                  r.supplierCost,
                  profit(r),
                  r.unbilledRevenue,
                  r.unbilledDriverCost,
                ].map((n, i) => (
                  <td
                    key={i}
                    className={i === 3 && n < 0 ? 'cost-negative' : ''}
                  >
                    {formatMoney(n, r.currency, locale)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.rows.length && (
        <p className="empty-small">
          {tr('선택한 항편 또는 출발월에 집계할 오더·원가가 없습니다.')}
        </p>
      )}
    </>
  );
}
export function ProfitReport({
  printing = false,
  initialPeriod = billingToday().slice(0, 7),
  initialFlightId = '',
}: {
  printing?: boolean;
  initialPeriod?: string;
  initialFlightId?: string;
}) {
  const { t: tr } = useAppLocale();
  const [period, setPeriod] = useState(initialPeriod),
    [flight, setFlight] = useState({
      id: initialFlightId,
      name: tr('선택한 항편'),
    });
  const params = new URLSearchParams({
    period,
    ...(flight.id ? { flightId: flight.id } : {}),
  });
  const { data, error, refresh } = useBillingResource<ProfitData>(
    '/api/costs/report?' + params,
  );
  return (
    <section>
      <div className={printing ? 'print-controls' : 'billing-toolbar'}>
        {!printing && (
          <>
            <Field label={tr('항편 출발월')}>
              <input
                type="month"
                disabled={!!flight.id}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              />
            </Field>
            <details className="cost-report-filter">
              <summary>
                {flight.id ? tr('항편 필터 적용 중') : tr('특정 항편 선택')}
              </summary>
              <DirectoryPicker
                kind="flight"
                value={flight}
                onChange={setFlight}
                optional
              />
            </details>
          </>
        )}
        <button
          className="btn secondary"
          disabled={!data}
          onClick={() => data && exportProfit(data)}
        >
          {tr('손익 CSV')}
        </button>
        {printing ? (
          <button
            className="btn primary"
            disabled={!data}
            onClick={() => window.print()}
          >
            {tr('인쇄 / PDF 저장')}
          </button>
        ) : (
          <a
            className="btn secondary"
            target="_blank"
            rel="noreferrer"
            href={'/costs/report/print?' + params}
          >
            {tr('인쇄 / PDF')}
          </a>
        )}
        <button className="btn secondary" onClick={() => void refresh()}>
          {tr('새로고침')}
        </button>
      </div>
      <h2>{tr('항편 · 화주별 누적 손익')}</h2>
      <p>
        {tr(
          '별도 조정·환불 전표는 월 매출·매입 통계와 마감 보고에 반영됩니다. 이 항편별 배부 보고에는 포함하지 않습니다.',
        )}
      </p>
      <p className="billing-hint">
        {flight.id
          ? tr('선택한 항편의 전체 기간 실적입니다.')
          : tr('항편에 설정된 현지시간 출발월 ') +
            period +
            tr(' 기준입니다.')}{' '}
        {tr(
          '확정 매출은 유효한 화주 명세서와 승인 실측 차액을 포함합니다. 기사 원가는 유효한 기사 명세서 기준이며 공급처 원가는 현재 확정 배부를 사용합니다. 미청구 운임·기사 미정산액은 손익에서 제외합니다. 복수 통화는 각각 표시하며 환산 합계나 전체 이익률을 계산하지 않습니다. 이월 화물의 매출·기사 원가·배부 원가는 현재 운송항편에 함께 집계하며 원가 전표 자체의 항편은 유지합니다. 귀속월을 기준으로 하는 매출·매입 통계와 집계 범위가 다릅니다.',
        )}
      </p>
      <Feedback error={tr(error)} />
      {!data && !error && <p>{tr('손익을 계산하고 있습니다…')}</p>}
      {data && <ProfitTable data={data} />}
      <p className="billing-hint">
        {tr(
          '등록한 운송 거래의 손익이며 세금·환차손익·미등록 경비를 포함한 순이익은 아닙니다. 미배부 비용은 화주 손익에 나누지 않고 항편 공통 행에 표시됩니다.',
        )}
      </p>
    </section>
  );
}
