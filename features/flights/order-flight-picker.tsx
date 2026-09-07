'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Feedback } from '@/components/shared/controls';
import type { FlightRow } from '@/domain/flights';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import { formatTime } from '@/domain/orders';
export function OrderFlightPicker({
  selected,
  onSelect,
  merchantId,
}: {
  selected: FlightRow | null;
  onSelect: (flight: FlightRow | null) => void;
  merchantId: string;
}) {
  const { t: tr, locale } = useAppLocale();
  const [query, setQuery] = useState(''),
    [page, setPage] = useState(0);
  const { data, error, loading, refresh } = useApiResource<{
    flights: FlightRow[];
    total: number;
    pageSize: number;
  }>(
    `/api/flights?${new URLSearchParams({ open: '1', q: query, page: String(page), ...(merchantId ? { merchantId } : {}) })}`,
  );
  const rows = data?.flights || [];
  return (
    <section className="order-flight-picker">
      <h3>{tr('항편 선택')}</h3>
      <div className="flight-toolbar">
        <label>
          {tr('항편·공항 검색')}
          <input
            value={query}
            placeholder={tr('항편명 또는 공항 코드')}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <button
          type="button"
          className="btn small"
          disabled={loading}
          onClick={() => {
            onSelect(null);
            void refresh();
          }}
        >
          {tr('최신 항편 불러오기')}
        </button>
      </div>
      <Choice
        label={tr('오더 항편')}
        value={selected?.id || 'none'}
        onChange={(id) => onSelect(rows.find((f) => f.id === id) || null)}
        items={[
          { value: 'none', label: tr('항편 미지정 · 일반 오더') },
          ...(selected && !rows.some((f) => f.id === selected.id)
            ? [
                {
                  value: selected.id,
                  label: tr('{0} · 선택됨', { '0': selected.code }),
                },
              ]
            : []),
          ...rows.map((f) => ({
            value: f.id,
            label: `${f.code} · ${f.origin} → ${f.destination} · ${formatTime(f.departureAt, f.timezone, locale)}`,
          })),
        ]}
      />
      <Feedback error={tr(error)} />
      {data && data.total > data.pageSize && (
        <div className="flight-pagination">
          <button
            type="button"
            className="btn small"
            disabled={page === 0 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            {tr('이전')}
          </button>
          <span>
            {page + 1} / {Math.ceil(data.total / data.pageSize)}
          </span>
          <button
            type="button"
            className="btn small"
            disabled={(page + 1) * data.pageSize >= data.total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            {tr('다음')}
          </button>
        </div>
      )}
      {selected && (
        <p>
          {tr('출발')}
          {formatTime(selected.departureAt, selected.timezone, locale)}
          {tr('· 입고 마감')}{' '}
          {formatTime(selected.cutoffAt, selected.timezone, locale)} ·{' '}
          {selected.timezone}
          <br />
          {selected.note}
        </p>
      )}
    </section>
  );
}
