'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { SettlementData } from '@/domain/settlement';
import { formatMoney } from '@/domain/money';
import { formatTime, statusLabels } from '@/domain/orders';
import type { Status } from '@/domain/types';
import { WeightSummary } from '@/features/weights/weight-summary';
import { TariffSummary } from '@/features/tariffs/summary';
import { ContractSummary } from '@/features/contracts/summary';
import { MeasurementSummary } from '@/features/remeasurements/summary';
export function StatementDocument({ data }: { data: SettlementData }) {
  const { t: tr, locale } = useAppLocale();
  return (
    <article className="statement-document">
      <header>
        <span>{tr('딸배맨 EXPRESS')}</span>
        <h1>
          {data.direction === 'receivable'
            ? tr('운송비 청구')
            : tr('기사 지급')}
          {tr('정산 산출서')}
        </h1>
        <p>
          {data.partnerName} · {data.period} · {data.currency}
        </p>
      </header>
      <div className="statement-meta">
        <span>{tr('입고 마감월 · 한국시간 기준')}</span>
        <span>
          {tr('산출일')}
          {formatTime(data.generatedAt, undefined, locale)}
          {tr('(한국시간)')}
        </span>
      </div>
      <div className="statement-totals">
        <div>
          <span>{tr('전체 산출액')}</span>
          <strong>{formatMoney(data.total, data.currency, locale)}</strong>
        </div>
        <div>
          <span>{tr('입고 완료분')}</span>
          <strong>
            {formatMoney(data.completedTotal, data.currency, locale)}
          </strong>
        </div>
        <div>
          <span>{tr('단가 미확정')}</span>
          <strong>
            {data.unpriced}
            {tr('건')}
          </strong>
        </div>
      </div>
      <p className="statement-caption">
        {tr(
          '오더 기준 산출서입니다. 미입고 건은 예상액이며, 발행 명세서와 실제 입금·지급 내역은 정산·결제에서 확인하세요. 항편 단가는 접수 당시 기준이며 승인된 실측을 반영합니다. 기발행 명세서의 별도 차액은 해당 오더에 합산하며, 차액 전표의 정산월은 승인월입니다.',
        )}
      </p>
      <div className="statement-scroll">
        <table>
          <thead>
            <tr>
              <th>{tr('오더 / 항편')}</th>
              <th>{tr('상태 / 명세서')}</th>
              <th>{tr('단가 × 수량')}</th>
              <th>
                {tr('금액 (')}
                {data.currency})
              </th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l) => (
              <tr key={l.orderId}>
                <td>
                  {l.reference}
                  <small>
                    {l.flightCode || tr('일반 오더')}
                    {l.calculation
                      ? ` · ${l.calculation.origin} → ${l.calculation.destination}`
                      : ''}
                  </small>
                </td>
                <td>
                  {tr(statusLabels[l.status as Status] || l.status)}
                  <small>{l.invoiceNumber || tr('미발행')}</small>
                  {l.pendingMeasurement && (
                    <small>{tr('실측 승인 대기 · 신규 발행 보류')}</small>
                  )}
                </td>
                <td>
                  {l.calculation ? (
                    <>
                      {formatMoney(
                        l.calculation.unitPrice,
                        data.currency,
                        locale,
                      )}{' '}
                      × {l.calculation.quantity}
                      {l.calculation.unit === 'box'
                        ? tr('박스')
                        : l.calculation.unit === 'order'
                          ? tr('건')
                          : 'kg'}
                    </>
                  ) : l.amount === null ? (
                    tr('관리자 확정 대기')
                  ) : (
                    tr('확정 금액')
                  )}
                  <WeightSummary weight={l.calculation?.weight} />
                  <MeasurementSummary basis={l.calculation?.remeasurement} />
                  {!!l.adjustments?.length && (
                    <small>
                      {tr('원본 명세서 외 실측 차액')}
                      {formatMoney(
                        l.adjustmentAmount || 0,
                        data.currency,
                        locale,
                      )}
                      {tr('포함 ·')}
                      {l.adjustments.length}
                      {tr('개 전표')}
                    </small>
                  )}
                  {data.direction === 'receivable' && l.calculation && (
                    <ContractSummary contract={l.calculation.contract} />
                  )}
                  <TariffSummary
                    tariff={l.calculation?.tariff}
                    currency={data.currency}
                  />
                </td>
                <td>
                  {l.amount === null
                    ? tr('미확정')
                    : formatMoney(l.amount, data.currency, locale)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={3}>
                {data.lines.length}
                {tr('건 합계 · 미확정 제외')}
              </th>
              <th>{formatMoney(data.total, data.currency, locale)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
      <footer>
        {tr(
          '통화별 산출 · 세금계산서 아님 · 최소 운임·유류할증은 표시된 산출 내역 기준입니다. 부가세·관세는 별도입니다.',
        )}
      </footer>
    </article>
  );
}
