/* eslint-disable next/no-img-element -- Signatures require authenticated direct image requests; no public image proxy. */
'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { ParcelProgress, ParcelReceipt } from '@/domain/parcels';
import { Feedback } from '@/components/shared/controls';
import { formatTime } from '@/domain/orders';
export function ParcelPanel({
  orderId,
  version = '',
}: {
  orderId: string;
  version?: string;
}) {
  const { t: tr, locale } = useAppLocale();
  const { data, error } = useBillingResource<{
    rows: ParcelProgress[];
    receipts: ParcelReceipt[];
    remaining: number;
  }>('/api/tracking/' + orderId + '/parcels?v=' + version);
  return (
    <section>
      <h3>
        {tr('박스별 진행 · 남은 화물')}
        {data?.remaining ?? '…'}
        {tr('박스')}
      </h3>
      <Feedback error={tr(error)} />
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('박스')}</th>
              <th>{tr('픽업')}</th>
              <th>{tr('입고')}</th>
              <th>{tr('배송지')}</th>
              <th>{tr('수취 확인')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((p) => (
              <tr key={p.parcel}>
                <th>
                  {p.parcel}
                  {tr('번')}
                </th>
                {[p.pickedAt, p.receivedAt, p.destinationAt, p.confirmedAt].map(
                  (at, i) => (
                    <td key={i}>
                      {at ? formatTime(at, undefined, locale) : tr('대기')}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data?.receipts.map((r) => (
        <details key={r.id}>
          <summary>
            {r.parcels.join(', ')}
            {tr('번 ·')}
            {r.recipientName} · {formatTime(r.createdAt, undefined, locale)}
          </summary>
          <img
            src={`/api/tracking/${orderId}/receipts/${r.id}`}
            alt={tr('수취인 서명')}
            width={360}
            height={180}
          />
          <p>{tr('이 서명은 표시된 박스의 수령 확인입니다.')}</p>
        </details>
      ))}
    </section>
  );
}
