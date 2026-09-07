'use client';
import { useAppLocale } from '@/features/i18n/provider';
/* eslint-disable next/no-img-element -- Protected signature must load with the viewer session, without image proxy caching. */
import { useState } from 'react';
import type { TrackingDetail } from '@/domain/tracking';
import { useLiveResource } from '@/hooks/use-live-resource';
import { formatTime } from '@/domain/orders';
import type { ParcelReceipt } from '@/domain/parcels';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback } from '@/components/shared/controls';
export function DeliveryPrint({ id }: { id: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error } = useLiveResource<TrackingDetail>(
      `/api/tracking/${id}`,
      false,
    ),
    [loaded, setLoaded] = useState<string[]>([]),
    [failed, setFailed] = useState(false);
  const { data: parcels, error: parcelError } = useBillingResource<{
    receipts: ParcelReceipt[];
  }>('/api/tracking/' + id + '/parcels');
  const receipts = parcels?.receipts || [];
  const ready = !!parcels && loaded.length >= (receipts.length || 1);
  if (!data)
    return (
      <main className="print-page">
        <Feedback error={tr(error)} />
        {!error && <p>{tr('배송 확인서를 불러오는 중…')}</p>}
      </main>
    );
  const { order: o, master: m, delivery: d } = data;
  if (d?.status !== 'delivered')
    return (
      <main className="print-page">
        {tr('서명을 포함한 배송 완료 처리가 필요합니다.')}
      </main>
    );
  return (
    <main className="print-page transport-document">
      <div className="print-controls">
        <button
          className="btn primary"
          disabled={!ready || failed}
          onClick={() => window.print()}
        >
          {tr('배송 확인서 인쇄 · PDF 저장')}
        </button>
        <Feedback
          error={
            failed || parcelError
              ? tr('서명을 불러오지 못했습니다. 새로고침하세요.')
              : ''
          }
        />
      </div>
      <header>
        <p>{tr('딸배맨 EXPRESS · PROOF OF DELIVERY')}</p>
        <h1>{tr('배송 확인서')}</h1>
        <span>{o.reference}</span>
      </header>
      <dl>
        <dt>{tr('출고 업체')}</dt>
        <dd>{o.merchantName}</dd>
        <dt>{tr('마스터 번호')}</dt>
        <dd>{m?.masterNumber || tr('미등록')}</dd>
        <dt>{tr('배송지')}</dt>
        <dd>{o.customerAddress}</dd>
        <dt>{tr('화물')}</dt>
        <dd>
          {o.items} · {o.boxes}
          {tr('박스 ·')}
          {o.weight}kg
        </dd>
        <dt>{tr('배송 기사')}</dt>
        <dd>{d.driverName}</dd>
        <dt>{tr('배송 완료')}</dt>
        <dd>
          {formatTime(d.deliveredAt!, undefined, locale)}
          {tr('(한국 시간)')}
        </dd>
        <dt>{tr('실제 수취인')}</dt>
        <dd>{d.recipientName}</dd>
      </dl>
      <h2>{tr('수취 확인 서명')}</h2>
      {receipts.length
        ? receipts.map((r) => (
            <section key={r.id}>
              <p>
                {r.parcels.join(', ')} {tr('번 박스')} · {r.recipientName} ·{' '}
                {formatTime(r.createdAt, undefined, locale)}
              </p>
              <img
                className="printed-signature"
                src={`/api/tracking/${id}/receipts/${r.id}`}
                alt={tr('수취 확인 서명')}
                onLoad={() =>
                  setLoaded((s) => (s.includes(r.id) ? s : [...s, r.id]))
                }
                onError={() => setFailed(true)}
              />
            </section>
          ))
        : parcels && (
            <img
              className="printed-signature"
              src={`/api/tracking/${id}/signature`}
              alt={tr('수취인이 직접 작성한 서명')}
              onLoad={() => setLoaded(['legacy'])}
              onError={() => setFailed(true)}
            />
          )}
      <footer>
        {tr('배송지에서')}
        {d.scannedCount}
        {tr('개 박스를 확인한 후 수취인의 서명을 첨부했습니다.')}
      </footer>
    </main>
  );
}
