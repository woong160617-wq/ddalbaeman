'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Feedback } from '@/components/shared/controls';
import { formatTime } from '@/domain/orders';
export function WarehouseHistory({ id, zone }: { id: string; zone: string }) {
  const [page, setPage] = useState(0);
  const { t: tr, locale } = useAppLocale(),
    { data, error } = useLiveResource<{
      rows: {
        id: string;
        parcel: number;
        fromCode: string | null;
        toCode: string | null;
        note: string;
        actorName: string;
        createdAt: string;
      }[];
    }>('/api/warehouse/history/' + id + '?page=' + page);
  return (
    <section className="panel">
      <h2>{tr('박스 이동 이력')}</h2>
      <Feedback error={error} />
      <div className="button-row">
        <button
          className="btn"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="btn"
          disabled={!data || data.rows.length < 100}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {data?.rows.map((r) => (
        <p key={r.id}>
          {formatTime(r.createdAt, zone, locale)} · {r.parcel}
          {tr('번 박스')} · {r.fromCode || tr('미배치')} →{' '}
          {r.toCode || tr('반출')} · {r.actorName} · {r.note}
        </p>
      ))}
      {data?.rows.length === 0 && <p>{tr('이동 기록이 없습니다.')}</p>}
    </section>
  );
}
