'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { TrackingRow } from '@/domain/tracking';
import { trackingLabel } from '@/domain/tracking';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Empty, Feedback } from '@/components/shared/controls';
export function TrackingBoard({
  deliveryOnly = false,
  merchantId,
  driverId,
  flightId,
  onClearFlight,
  onOpen,
}: {
  deliveryOnly?: boolean;
  merchantId?: string;
  driverId?: string;
  flightId?: string;
  onClearFlight?: () => void;
  onOpen: (id: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const [page, setPage] = useState(0),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState('all');
  const params = new URLSearchParams({
    page: String(page),
    q: query,
    status,
    ...(deliveryOnly ? { delivery: '1' } : {}),
    ...(merchantId ? { merchantId } : {}),
    ...(driverId ? { driverId } : {}),
    ...(flightId ? { flightId } : {}),
  });
  const { data, error, loading, refresh } = useLiveResource<{
    orders: TrackingRow[];
    total: number;
    pageSize: number;
  }>(`/api/tracking?${params}`);
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('발송건 배송 추적')}</p>
          <h1>
            {deliveryOnly ? tr('최종 배송 업무') : tr('발송건 배송 추적')}
          </h1>
          <p>
            {deliveryOnly
              ? tr(
                  '지정받은 배송을 확인하고, 배송지 스캔 후 수취인 서명을 받으세요.',
                )
              : tr('픽업·입고·마스터 운송·배송 완료를 확인하세요.')}
          </p>
        </div>
      </div>
      <div className="flight-toolbar">
        {flightId && (
          <button className="text-button" onClick={onClearFlight}>
            {tr('선택 항편 해제 · 전체 보기')}
          </button>
        )}
        <label>
          {tr('운송장·마스터·항편·고객 검색')}
          <input
            value={query}
            maxLength={100}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={tr('DB-, 마스터 번호…')}
          />
        </label>
        <Choice
          label={tr('배송 상태')}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
          items={[
            { value: 'all', label: tr('전체') },
            { value: 'pending', label: tr('배송 진행 중') },
            { value: 'delivered', label: tr('배송 완료') },
          ]}
        />
        <button className="btn" disabled={loading} onClick={refresh}>
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      <div className="tracking-cards">
        {data?.orders.map((o) => (
          <button
            className="tracking-card"
            key={o.id}
            onClick={() => onOpen(o.id)}
          >
            <header>
              <strong>{o.reference}</strong>
              <span
                className={o.deliveryStatus === 'delivered' ? 'complete' : ''}
              >
                {trackingLabel(o)}
              </span>
            </header>
            <h3>
              {o.customerName} · {o.boxes}
              {tr('박스')}
            </h3>
            <p>{o.customerAddress}</p>
            <p>
              {o.flightCode || tr('항편 미지정')} ·{' '}
              {o.masterNumber || tr('마스터 등록 대기')}
            </p>
            <footer>
              <span>
                {tr('픽업')}
                {o.pickedCount}/{o.boxes}
              </span>
              <span>
                {tr('입고')}
                {o.receivedCount}/{o.boxes}
              </span>
              <span>
                {tr('배송지')}
                {o.scannedCount}/{o.boxes}
              </span>
            </footer>
          </button>
        ))}
      </div>
      {loading && !data && <output>{tr('배송 정보를 불러오는 중…')}</output>}
      {data && !data.orders.length && (
        <Empty
          title={
            deliveryOnly
              ? tr('지정된 배송이 없습니다')
              : tr('발송건이 없습니다')
          }
          description={
            deliveryOnly
              ? tr(
                  '관리자가 입고 마감된 오더의 배송 기사를 지정하면 표시됩니다.',
                )
              : tr('검색 조건을 확인하거나 오더를 접수하세요.')
          }
        />
      )}
      <div className="flight-pagination">
        <span>
          {tr('총')}
          {data?.total || 0}
          {tr('건')}
        </span>
        <button
          className="btn small"
          disabled={!page || loading}
          onClick={() => setPage((p) => p - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="btn small"
          disabled={!data || (page + 1) * 30 >= data.total || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          {tr('다음')}
        </button>
      </div>
    </section>
  );
}
