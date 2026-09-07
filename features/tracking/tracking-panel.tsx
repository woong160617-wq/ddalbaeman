'use client';
import { useAppLocale } from '@/features/i18n/provider';
/* eslint-disable next/no-img-element -- Protected signature must load with the viewer session, without image proxy caching. */
import { useEffect, useState } from 'react';
import type { TrackingDetail } from '@/domain/tracking';
import { masterStages } from '@/domain/tracking';
import type { Workspace } from '@/domain/types';
import { formatTime } from '@/domain/orders';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { DeliveryCompletion } from './delivery-completion';
import { ParcelPanel } from '@/features/parcels/progress';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { ParcelProgress } from '@/domain/parcels';
export function TrackingPanel({
  id,
  workspace,
  onScan,
  onEditingChange,
}: {
  id: string;
  workspace: Workspace;
  onScan: () => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [signing, setSigning] = useState(false),
    [driverId, setDriver] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const {
    data,
    error: loadError,
    loading,
    refresh,
  } = useLiveResource<TrackingDetail>(`/api/tracking/${id}`, !signing);
  const { data: parcelData } = useBillingResource<{
    rows: ParcelProgress[];
  }>(
    '/api/tracking/' +
      id +
      '/parcels?v=' +
      (data?.delivery?.revision || data?.order.receivedCount || ''),
  );
  const availableParcels =
    parcelData?.rows
      .filter((p) => p.destinationAt && !p.confirmedAt)
      .map((p) => p.parcel) || [];
  useEffect(() => {
    onEditingChange?.(signing || busy);
    return () => onEditingChange?.(false);
  }, [signing, busy, onEditingChange]);
  if (!data)
    return loading ? (
      <p>{tr('배송 정보를 불러오는 중…')}</p>
    ) : (
      <Feedback error={loadError || tr('배송 정보를 불러오지 못했습니다.')} />
    );
  const { order, master, delivery } = data;
  const stages = [
    [tr('픽업'), order.pickedCount === order.boxes],
    [tr('입고 마감'), order.receivedCount === order.boxes],
    [tr('마스터 운송'), !!master && master.stage !== 'registered'],
    [tr('배송지 확인'), delivery?.scannedCount === order.boxes],
    [tr('서명 · 완료'), delivery?.status === 'delivered'],
  ] as const;
  return (
    <div className="tracking-panel">
      <div className="tracking-heading">
        <strong>
          {order.reference} · {order.boxes}
          {tr('박스')}
        </strong>
        <button
          className="text-button"
          disabled={loading || signing}
          onClick={refresh}
        >
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={error || loadError} />
      <ol className="tracking-stages">
        {stages.map(([label, done], i) => (
          <li key={label} className={done ? 'done' : ''}>
            <span>{done ? '✓' : i + 1}</span>
            {tr(label)}
          </li>
        ))}
      </ol>
      {data.alerts.map((a) => (
        <div
          key={a.id}
          className={`transport-warning ${a.severity}`}
          role="alert"
        >
          <strong>⚠ {tr(a.title)}</strong>
          <p>{a.body}</p>
        </div>
      ))}
      <section className="tracking-summary">
        <h3>{tr('마스터 트래킹')}</h3>
        {master ? (
          <>
            <strong>{master.masterNumber}</strong>
            <p>
              {tr(masterStages.find((s) => s.value === master.stage)?.label)} ·{' '}
              {master.location}
            </p>
            <small>
              {formatTime(master.occurredAt, undefined, locale)}
              {tr('· 관리자 입력')}
            </small>
            {master.trackingUrl && (
              <a
                className="inline-link"
                href={master.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {tr('운송사 조회 열기 ↗')}
              </a>
            )}
          </>
        ) : (
          <p>{tr('항편에 마스터를 등록하면 자동으로 연결됩니다.')}</p>
        )}
      </section>
      <section className="tracking-summary">
        <h3>{tr('최종 배송')}</h3>
        <p>
          {order.customerName} ·{' '}
          <a href={`tel:${order.customerPhone}`}>{order.customerPhone}</a>
        </p>
        <p>{order.customerAddress}</p>
        <p>
          {tr('입고')}
          {order.receivedCount}/{order.boxes}
          {tr('· 배송지')} {delivery?.scannedCount || 0}/{order.boxes}
          {tr('박스')}
        </p>
        {delivery && (
          <p>
            {tr('담당 기사 ·')}
            {delivery.driverName}
          </p>
        )}
        {data.viewerRole === 'admin' &&
          order.receivedCount > 0 &&
          !['issue', 'cancelled'].includes(order.status) &&
          (!delivery ||
            (delivery.status === 'assigned' &&
              delivery.scannedCount === 0)) && (
            <div className="delivery-assignment">
              <Choice
                label={tr('최종 배송 기사')}
                value={driverId || delivery?.driverId || ''}
                onChange={setDriver}
                items={workspace.partners
                  .filter((p) => p.kind === 'driver' && p.active)
                  .map((p) => ({ value: p.id, label: p.name }))}
              />
              <button
                className="btn"
                disabled={busy || !(driverId || delivery?.driverId)}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await post(`/api/tracking/${id}/delivery`, {
                      driverId: driverId || delivery?.driverId,
                      revision: delivery?.revision || '',
                    });
                    refresh();
                  } catch (e) {
                    setError(message(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {tr('배송 기사 지정')}
              </button>
            </div>
          )}
        {data.canDeliver && delivery?.status !== 'delivered' && !signing && (
          <div className="button-row">
            <button className="btn" onClick={onScan}>
              {tr('배송지 QR 스캔')}
            </button>
            <button
              className="btn primary"
              disabled={!availableParcels.length}
              onClick={() => setSigning(true)}
            >
              {tr('수취인 서명 받기')}
            </button>
          </div>
        )}
        {signing && delivery && (
          <DeliveryCompletion
            delivery={delivery}
            availableParcels={availableParcels}
            onSaved={() => {
              setSigning(false);
              refresh();
            }}
            onCancel={() => setSigning(false)}
          />
        )}{' '}
        {delivery?.status === 'delivered' && (
          <div className="delivery-proof">
            <strong>
              {tr('배송 완료 ·')}
              {delivery.recipientName}
              {tr('수령')}
            </strong>
            <p>{formatTime(delivery.deliveredAt!, undefined, locale)}</p>
            <img
              src={`/api/tracking/${id}/signature`}
              alt={tr('{0} 수취 확인 서명', { '0': delivery.recipientName })}
            />
            <a
              className="inline-link"
              href={`/delivery/${id}/print`}
              target="_blank"
              rel="noopener"
            >
              {tr('배송 확인서 인쇄 · PDF 저장 ↗')}
            </a>
          </div>
        )}
      </section>
      <section>
        <ParcelPanel
          orderId={id}
          version={
            (data.delivery?.revision || '') +
            order.receivedCount +
            ':' +
            order.pickedCount
          }
        />
        <h3>{tr('운송 이력')}</h3>
        <p className="help-text">
          {tr(
            '표시 시간은 한국 시간 기준입니다. 마스터 이력은 연결된 항편과 공유됩니다.',
          )}
        </p>
        <ol className="tracking-timeline">
          {data.timeline.map((e) => (
            <li key={e.id}>
              <span className={`timeline-marker ${e.source}`} />
              <div>
                <strong>{tr(e.label)}</strong>
                <p>{e.detail}</p>
                <time dateTime={e.at}>
                  {formatTime(e.at, undefined, locale)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
