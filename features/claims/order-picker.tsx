'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback } from '@/components/shared/controls';
export interface ClaimOrderChoice {
  id: string;
  reference: string;
  boxes: number;
}
export function ClaimOrderPicker({
  value,
  onChange,
  merchantId,
}: {
  value: ClaimOrderChoice | null;
  onChange: (v: ClaimOrderChoice | null) => void;
  merchantId?: string;
}) {
  const { t: tr } = useAppLocale();
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0);
  const { data, error } = useBillingResource<{
    orders: ClaimOrderChoice[];
    total: number;
  }>(
    value
      ? null
      : '/api/tracking?' +
          new URLSearchParams({
            q,
            page: String(page),
            ...(merchantId ? { merchantId } : {}),
          }),
  );
  return (
    <div>
      <h3>{tr('대상 오더')}</h3>
      {value ? (
        <p>
          {value.reference}
          <button
            type="button"
            className="text-button"
            onClick={() => onChange(null)}
          >
            {tr('다시 선택')}
          </button>
        </p>
      ) : (
        <>
          <input
            aria-label={tr('오더 검색')}
            value={q}
            placeholder={tr('오더번호 · 수취인 검색')}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
          <Feedback error={tr(error)} />
          <div className="cost-picker-results">
            {data?.orders.map((o) => (
              <button type="button" key={o.id} onClick={() => onChange(o)}>
                {o.reference} · {o.boxes}
                {tr('박스')}
              </button>
            ))}
          </div>
          <div className="button-row">
            <button
              type="button"
              className="btn secondary"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              {tr('이전')}
            </button>
            <span>
              {page + 1}
              {tr('페이지')}
            </span>
            <button
              type="button"
              className="btn secondary"
              disabled={(page + 1) * 30 >= (data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              {tr('다음')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
