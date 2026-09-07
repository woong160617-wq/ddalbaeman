'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { InvoiceAdjustmentLinks } from '@/features/remeasurements/invoice-links';
import { InvoiceLedgerLinks } from '@/features/ledger/invoice-links';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import type { InvoiceDetail } from '@/domain/billing';
import { invoiceStatus } from '@/domain/billing';
import type { Calculation } from '@/domain/settlement';
import { formatMoney, majorAmount } from '@/domain/money';
import { Feedback } from '@/components/shared/controls';
import { downloadCsv } from './export';
import { WeightSummary } from '@/features/weights/weight-summary';
import { TariffSummary } from '@/features/tariffs/summary';
import { ContractSummary } from '@/features/contracts/summary';
import { MeasurementSummary } from '@/features/remeasurements/summary';
import {
  contractCsvHeaders,
  contractCsvCells,
} from '@/domain/contracts/presentation';
import {
  tariffCsvHeaders,
  tariffCsvCells,
} from '@/domain/tariffs/presentation';
import {
  weightCsvHeaders,
  weightCsvCells,
} from '@/domain/weights/presentation';
export function InvoicePrint({ id }: { id: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error } = useApiResource<InvoiceDetail>(
    `/api/billing/${encodeURIComponent(id)}`,
  );
  const lines =
    data?.lines.map((l) => ({
      ...l,
      pricing: l.calculation
        ? (JSON.parse(l.calculation) as Calculation)
        : null,
    })) || [];
  return (
    <main className="print-page">
      <div className="print-controls">
        <button className="btn" disabled={!data} onClick={() => window.print()}>
          {tr('인쇄 / PDF 저장')}
        </button>
        <button
          className="btn"
          disabled={!data}
          onClick={() => {
            if (data)
              downloadCsv(`${data.invoice.number}.csv`, [
                [
                  tr('명세서'),
                  tr('거래처'),
                  tr('정산월'),
                  tr('통화'),
                  tr('오더'),
                  tr('항편'),
                  tr('단가'),
                  tr('수량'),
                  tr('단위'),
                  tr('금액'),
                  ...weightCsvHeaders,
                  ...tariffCsvHeaders,
                  ...contractCsvHeaders,
                  tr('실측 승인번호'),
                  tr('변경 전 kg'),
                  tr('승인 실측 kg'),
                  tr('승인일'),
                  tr('승인자'),
                ],
                ...lines.map((l) => [
                  data.invoice.number,
                  data.invoice.partnerName,
                  data.invoice.period,
                  data.invoice.currency,
                  l.reference,
                  l.pricing?.code,
                  l.pricing
                    ? majorAmount(l.pricing.unitPrice, data.invoice.currency)
                    : '',
                  l.pricing?.quantity,
                  l.pricing?.unit,
                  majorAmount(l.amount, data.invoice.currency),
                  ...weightCsvCells(l.pricing?.weight),
                  ...tariffCsvCells(l.pricing?.tariff, data.invoice.currency),
                  ...contractCsvCells(l.pricing?.contract),
                  l.pricing?.remeasurement?.id,
                  l.pricing?.remeasurement?.originalKg,
                  l.pricing?.remeasurement?.measuredKg,
                  l.pricing?.remeasurement?.approvedAt,
                  l.pricing?.remeasurement?.approvedBy,
                ]),
              ]);
          }}
        >
          {tr('CSV 다운로드')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      {data && (
        <article className="statement-document">
          <header>
            <span>{tr('딸배맨 EXPRESS')}</span>
            <h1>
              {data.invoice.direction === 'receivable'
                ? tr('업주 청구')
                : tr('기사 지급')}{' '}
              {tr('정산 명세서')}
            </h1>
            <p>
              {data.invoice.partnerName} · {data.invoice.period} ·{' '}
              {data.invoice.currency}
            </p>
          </header>
          <InvoiceLedgerLinks data={data} />
          <div className="statement-meta">
            <span>{data.invoice.number}</span>
            <span>
              {invoiceStatus(data.invoice)}
              {tr('· 결제 기한')}
              {data.invoice.dueDate}
            </span>
          </div>
          <div className="statement-totals">
            <div>
              <span>{tr('발행 총액')}</span>
              <strong>
                {formatMoney(data.invoice.total, data.invoice.currency, locale)}
              </strong>
            </div>
            <div>
              <span>{tr('입금·지급 확인')}</span>
              <strong>
                {formatMoney(data.invoice.paid, data.invoice.currency, locale)}
              </strong>
            </div>
            <div>
              <span>{tr('미결제 잔액')}</span>
              <strong>
                {formatMoney(
                  data.invoice.status === 'void'
                    ? 0
                    : data.invoice.total - data.invoice.paid,
                  data.invoice.currency,
                  locale,
                )}
              </strong>
            </div>
          </div>
          {data.invoice.memo && (
            <p className="statement-caption">{data.invoice.memo}</p>
          )}
          <div className="statement-scroll">
            <table>
              <thead>
                <tr>
                  <th>{tr('오더')}</th>
                  <th>{tr('항편')}</th>
                  <th>{tr('단가 × 수량')}</th>
                  <th>{tr('금액')}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id}>
                    <td>{l.reference}</td>
                    <td>
                      {l.pricing?.code || tr('일반 오더')}
                      {l.pricing && (
                        <small>
                          {l.pricing.origin} → {l.pricing.destination}
                        </small>
                      )}
                    </td>
                    <td>
                      {l.pricing
                        ? tr('{0} × {1}{2}', {
                            '0': formatMoney(
                              l.pricing.unitPrice,
                              data.invoice.currency,
                              locale,
                            ),
                            '1': l.pricing.quantity,
                            '2':
                              l.pricing.unit === 'box'
                                ? tr('박스')
                                : l.pricing.unit === 'order'
                                  ? tr('건')
                                  : 'kg',
                          })
                        : tr('합의 금액')}
                      <WeightSummary weight={l.pricing?.weight} />
                      <MeasurementSummary basis={l.pricing?.remeasurement} />
                      {data.invoice.direction === 'receivable' && l.pricing && (
                        <ContractSummary contract={l.pricing.contract} />
                      )}
                      <TariffSummary
                        tariff={l.pricing?.tariff}
                        currency={data.invoice.currency}
                      />
                    </td>
                    <td>
                      {formatMoney(l.amount, data.invoice.currency, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={3}>
                    {tr('총')}
                    {lines.length}
                    {tr('건')}
                  </th>
                  <th>
                    {formatMoney(
                      data.invoice.total,
                      data.invoice.currency,
                      locale,
                    )}
                  </th>
                </tr>
              </tfoot>
            </table>
          </div>
          <footer>
            <InvoiceAdjustmentLinks data={data} />
            {tr(
              '통화별 명세서 · 세금계산서 아님 · 항편 단가는 접수 당시 기준. 발행 후 실측 차액은 별도 내역서에서 확인하세요.',
            )}
          </footer>
        </article>
      )}
    </main>
  );
}
