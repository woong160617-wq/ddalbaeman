'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { CompanyNotice } from '@/domain/notices';
import { formatTime } from '@/domain/orders';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Empty, Feedback } from '@/components/shared/controls';
export function NoticeInbox({
  merchantId,
  alertId,
  onClear,
}: {
  merchantId?: string;
  alertId?: string;
  onClear: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [page, setPage] = useState(0),
    [unread, setUnread] = useState(false);
  const params = new URLSearchParams({
    page: String(page),
    unread: unread ? '1' : '0',
    ...(merchantId ? { merchantId } : {}),
    ...(alertId ? { alertId } : {}),
  });
  const { data, error, refresh } = useLiveResource<{
    notices: CompanyNotice[];
    total: number;
    unread: number;
  }>(`/api/notices?${params}`);
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('업체 공문함')}</p>
          <h1>{tr('업체 공문함')}</h1>
          <p>
            {tr(
              '항편 특이사항과 해결 안내 · 공문을 열어 인쇄하거나 PDF로 저장하세요.',
            )}
          </p>
        </div>
      </div>
      <div className="flight-toolbar">
        <label className="check-label">
          <input
            type="checkbox"
            checked={unread}
            onChange={(e) => {
              setUnread(e.target.checked);
              setPage(0);
            }}
          />
          {tr('미열람 공문만')}
        </label>
        <button className="btn" onClick={refresh}>
          {tr('새로고침')}
        </button>
        {alertId && (
          <button
            className="text-button"
            onClick={() => {
              setPage(0);
              onClear();
            }}
          >
            {tr('전체 공문 보기')}
          </button>
        )}
      </div>
      <Feedback error={tr(error)} />
      <div className="notice-list">
        {data?.notices.map((n) => (
          <a
            key={n.id}
            className="notice-card"
            href={`/notices/${n.id}/print`}
            target="_blank"
            rel="noopener"
          >
            <header>
              <span className={n.readAt ? 'notice-read' : 'notice-new'}>
                {n.readAt ? tr('열람 확인') : tr('미열람')}
              </span>
              <small>{n.number}</small>
            </header>
            <h3>{tr(n.title)}</h3>
            <p>
              {n.merchantName} · {n.flightCode} ·{' '}
              {n.masterNumber || tr('마스터 등록 전')}
            </p>
            <footer>
              {formatTime(n.createdAt, undefined, locale)}
              {tr('· 공문 열기 ↗')}
            </footer>
          </a>
        ))}
      </div>
      {data && !data.notices.length && (
        <Empty
          title={tr('수신 공문이 없습니다')}
          description={tr(
            '항편 특이사항이 등록되면 해당 업체의 공문이 자동으로 발행됩니다.',
          )}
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
          disabled={!page}
          onClick={() => setPage((p) => p - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="btn small"
          disabled={!data || (page + 1) * 30 >= data.total}
          onClick={() => setPage((p) => p + 1)}
        >
          {tr('다음')}
        </button>
      </div>
    </section>
  );
}
