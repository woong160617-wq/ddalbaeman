'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { PackingExportRecord } from '@/domain/packing/types';
import { useLiveResource } from '@/hooks/use-live-resource';
import { formatTime } from '@/domain/orders';
import { Feedback } from '@/components/shared/controls';
export function ExportHistory({
  flightId,
  revision,
}: {
  flightId: string;
  revision: number;
}) {
  const { t: tr, locale } = useAppLocale();
  const [page, setPage] = useState(0);
  const { data, error } = useLiveResource<{
    exports: PackingExportRecord[];
    total: number;
  }>(
    `/api/packing-exports?page=${page}&flightId=${encodeURIComponent(flightId)}&refresh=${revision}`,
  );
  return (
    <section className="packing-export-history">
      <h2>{tr('생성한 취합 파일')}</h2>
      <p>
        {tr(
          '발행 당시 내용을 보관합니다. 패킹을 수정했다면 새로 취합해 주세요.',
        )}
      </p>
      <Feedback error={tr(error)} />
      {data?.exports.map((e) => (
        <a
          className="packing-export-row"
          key={e.id}
          href={`/api/packing-exports/${e.id}`}
        >
          <strong>
            {e.flightCode || tr('항편 미지정')} · {e.orderCount}
            {tr('건 /')}
            {e.boxCount}
            {tr('박스')}
          </strong>
          <small>
            {e.masterNumber || tr('마스터 미등록')} · {e.grossGrams / 1000}kg ·{' '}
            {formatTime(e.createdAt, undefined, locale)} · {e.actorName}
          </small>
          <span>{tr('취합 엑셀 다운로드 ↓')}</span>
        </a>
      ))}
      {data && !data.exports.length && (
        <p className="empty-small">{tr('생성한 취합 파일이 없습니다.')}</p>
      )}
      <div className="flight-pagination">
        <span>
          {tr('총')}
          {data?.total || 0}
          {tr('개 파일')}
        </span>
        <button
          className="btn small"
          disabled={!page}
          onClick={() => setPage((p) => p - 1)}
        >
          {tr('이전')}
        </button>
        <button
          className="btn small"
          disabled={!data || (page + 1) * 20 >= data.total}
          onClick={() => setPage((p) => p + 1)}
        >
          {tr('다음')}
        </button>
      </div>
    </section>
  );
}
