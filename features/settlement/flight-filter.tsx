'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Feedback } from '@/components/shared/controls';
import type { FlightRow } from '@/domain/flights';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
export function SettlementFlightFilter({
  value,
  onChange,
  controlLabel = '정산 항편',
}: {
  value: string;
  onChange: (v: string) => void;
  controlLabel?: string;
}) {
  const { t: tr } = useAppLocale();
  const [q, setQuery] = useState(''),
    [page, setPage] = useState(0),
    [label, setLabel] = useState(tr('선택한 항편'));
  const { data, error, loading } = useApiResource<{
    flights: FlightRow[];
    total: number;
    pageSize: number;
  }>(`/api/flights?${new URLSearchParams({ q, page: String(page) })}`);
  const items = (data?.flights || []).map((f) => ({
    value: f.id,
    label: `${f.code} · ${f.origin} → ${f.destination} · ${f.departureAt.slice(0, 10)}`,
  }));
  return (
    <div className="settlement-flight-filter">
      <label>
        {tr('항편 찾기')}
        <input
          value={q}
          placeholder={tr('항편명 / 공항 검색')}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <Choice
        label={controlLabel}
        value={value || 'all'}
        onChange={(id) => {
          setLabel(
            items.find((i) => i.value === id)?.label || tr('선택한 항편'),
          );
          onChange(id === 'all' ? '' : id);
        }}
        items={[
          { value: 'all', label: tr('전체 항편 · 일반 오더') },
          ...(value && !items.some((i) => i.value === value)
            ? [{ value, label }]
            : []),
          ...items,
        ]}
      />
      {data && data.total > data.pageSize && (
        <div className="flight-pagination">
          <button
            className="text-button"
            disabled={page === 0 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            {tr('이전 항편')}
          </button>
          <span>{page + 1}</span>
          <button
            className="text-button"
            disabled={(page + 1) * data.pageSize >= data.total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            {tr('다음 항편')}
          </button>
        </div>
      )}
      <Feedback error={tr(error)} />
    </div>
  );
}
