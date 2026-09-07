'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Field, Feedback } from '@/components/shared/controls';
import { CustomsPanel } from './panel';
export function CustomsBoard({
  merchantId,
  onPacking,
}: {
  merchantId?: string;
  onPacking: (id: string) => void;
}) {
  const { t: tr } = useAppLocale(),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState(''),
    { data, error } = useLiveResource<{
      rows: {
        id: string;
        reference: string;
        merchantName: string;
        customerName: string;
        packingId: string;
        documents: number;
      }[];
      total: number;
    }>(
      '/api/customs?' +
        new URLSearchParams({
          q,
          page: String(page),
          ...(merchantId ? { merchantId } : {}),
        }),
    );
  return (
    <section className="billing-page">
      <h1>{tr('상업송장 · 통관 자료')}</h1>
      <Field label={tr('운송장·업체·수하인 검색')}>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
      </Field>
      <Feedback error={error} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {['운송장', '업체', '수하인', '패킹', '발행 송장'].map((k) => (
                <th key={k}>{tr(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <button
                    className="text-button"
                    onClick={() => setSelected(r.id)}
                  >
                    {r.reference}
                  </button>
                </td>
                <td>{r.merchantName}</td>
                <td>{r.customerName}</td>
                <td>{tr(r.packingId ? '등록' : '미등록')}</td>
                <td>{r.documents}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="button-row">
        <button
          className="btn"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>
          {page + 1} · {data?.total || 0}
        </span>
        <button
          className="btn"
          disabled={(page + 1) * 30 >= (data?.total || 0)}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {selected && (
        <CustomsPanel
          key={selected}
          orderId={selected}
          onPacking={() => onPacking(selected)}
        />
      )}
    </section>
  );
}
