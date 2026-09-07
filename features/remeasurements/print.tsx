'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback } from '@/components/shared/controls';
import type { MeasurementDetail } from '@/domain/remeasurements/types';
import { formatMoney, majorAmount } from '@/domain/money';
import { formatTime } from '@/domain/orders';
import { downloadCsv } from '@/features/settlement/export';
import { PriceComparison } from './summary';
import { AdjustmentList } from './adjustments';
export function MeasurementPrint({ id }: { id: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error } = useBillingResource<MeasurementDetail>(
    `/api/orders/${id}/remeasurements`,
  );
  return (
    <main className="print-page">
      <div className="print-controls">
        <button className="btn" disabled={!data} onClick={() => window.print()}>
          {tr('인쇄 / PDF 저장')}
        </button>
        <button
          className="btn secondary"
          disabled={!data}
          onClick={() => {
            if (data)
              downloadCsv(
                tr('실측차액_{0}.csv', { '0': data.order.reference }),
                [
                  [
                    tr('오더'),
                    tr('실측번호'),
                    tr('상태'),
                    tr('이전kg'),
                    tr('실측kg'),
                    tr('통화'),
                    tr('변경전 운임'),
                    tr('실측 운임'),
                    tr('차액'),
                    tr('정정 사유'),
                    tr('확인자'),
                    tr('확인일'),
                    tr('검토 근거'),
                    tr('별도전표 금액'),
                    tr('입금환급 확인액'),
                    tr('잔액'),
                  ],
                  ...data.reviews.map((r) => {
                    const a = data.adjustments.find((a) => a.id === r.id);
                    return [
                      data.order.reference,
                      r.id,
                      r.status,
                      r.before.weight,
                      r.after.weight,
                      r.currency,
                      majorAmount(r.before.charge.amount, r.currency),
                      majorAmount(r.after.charge.amount, r.currency),
                      majorAmount(r.delta, r.currency),
                      r.reason,
                      r.reviewedName,
                      r.reviewedAt,
                      r.reviewReason,
                      a ? majorAmount(a.amount, r.currency) : '',
                      a ? majorAmount(a.settled, r.currency) : '',
                      a
                        ? majorAmount(
                            Math.abs(a.amount) - a.settled,
                            r.currency,
                          )
                        : '',
                    ];
                  }),
                ],
              );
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
            <h1>{tr('입고 실측·차액 내역서')}</h1>
            <p>
              {data.order.reference} · {data.order.currency} ·{' '}
              {data.order.boxes}
              {tr('박스')}
            </p>
          </header>
          <PriceComparison
            before={data.original}
            after={data.current}
            currency={data.order.currency}
            beforeLabel={tr('접수 원본')}
            afterLabel={tr('현재 승인 기준')}
          />
          {data.reviews.map((r) => (
            <section className="measurement-card" key={r.id}>
              <h3>
                {r.status === 'approved'
                  ? tr('승인 완료')
                  : r.status === 'rejected'
                    ? tr('반려')
                    : tr('승인 대기')}
              </h3>
              <p>
                {r.before.weight}kg → {r.after.weight}
                {tr('kg · 차액')} {formatMoney(r.delta, r.currency, locale)}
              </p>
              <p>{r.reason}</p>
              <p>
                {tr('등록')}
                {r.createdName} · {formatTime(r.createdAt, undefined, locale)}
              </p>
              <p>
                {r.reviewedName &&
                  tr('검토 {0} · {1}', {
                    '0': r.reviewedName,
                    '1': formatTime(r.reviewedAt!, undefined, locale),
                  })}{' '}
                {r.reviewReason}
              </p>
              <p>
                {tr('증빙:')}{' '}
                {r.evidenceIds
                  .map(
                    (id) => data.evidence.find((f) => f.id === id)?.name || id,
                  )
                  .join(', ')}
              </p>
            </section>
          ))}
          <AdjustmentList data={data} />
        </article>
      )}
    </main>
  );
}
