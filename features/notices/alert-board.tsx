'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { FlightAlert } from '@/domain/notices';
import { formatTime } from '@/domain/orders';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback, Empty } from '@/components/shared/controls';
import { patch, message } from '@/lib/api';
export function AlertBoard({
  onNotices,
}: {
  onNotices: (alertId: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [status, setStatus] = useState('active'),
    [page, setPage] = useState(0),
    [resolving, setResolving] = useState(''),
    [resolution, setResolution] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<{
    alerts: FlightAlert[];
    total: number;
  }>(`/api/alerts?status=${status}&page=${page}`, !resolving);
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('특이 항편 경고')}</p>
          <h1>{tr('특이 항편 경고')}</h1>
          <p>
            {tr(
              '항편 메뉴에서 특이사항을 등록하세요. 발행된 업체별 공문과 열람 상태를 확인할 수 있습니다.',
            )}
          </p>
        </div>
      </div>
      <div className="flight-toolbar">
        <Choice
          label={tr('처리 상태')}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
            setResolving('');
          }}
          items={[
            { value: 'active', label: tr('미해결 경고') },
            { value: 'resolved', label: tr('해결 완료') },
          ]}
        />
        <button className="btn" disabled={!!resolving} onClick={refresh}>
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={error || loadError} />
      {data?.alerts.map((a) => (
        <article key={a.id} className={`transport-warning ${a.severity}`}>
          <header>
            <strong>
              {a.flightCode} · {tr(a.title)}
            </strong>
            <span>
              {a.severity === 'critical' ? tr('긴급') : tr('주의')} ·{' '}
              {formatTime(a.createdAt, undefined, locale)}
            </span>
          </header>
          <p>{a.body}</p>
          <div className="button-row">
            <button className="text-button" onClick={() => onNotices(a.id)}>
              {tr('업체 공문')}
              {a.notices}
              {tr('건 · 미열람')}
              {a.unread}
              {tr('건 →')}
            </button>
            {a.status === 'active' && (
              <button
                className="btn small"
                onClick={() => {
                  setResolving(a.id);
                  setResolution('');
                  setError('');
                }}
              >
                {tr('해결 안내 작성')}
              </button>
            )}
          </div>
          {a.status === 'resolved' && (
            <p className="resolution-text">
              {tr('해결 안내 ·')}
              {a.resolution}
            </p>
          )}
          {resolving === a.id && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError('');
                try {
                  await patch(`/api/alerts/${a.id}`, {
                    resolution,
                    revision: a.revision,
                  });
                  setResolving('');
                  refresh();
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Field label={tr('업체에 발행할 해결 안내')}>
                <textarea
                  required
                  maxLength={4000}
                  rows={4}
                  disabled={busy}
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
              </Field>
              <div className="button-row">
                <button
                  className="btn"
                  type="button"
                  disabled={busy}
                  onClick={() => setResolving('')}
                >
                  {tr('돌아가기')}
                </button>
                <button className="btn primary" disabled={busy}>
                  {tr('해결 처리 · 후속 공문 발행')}
                </button>
              </div>
            </form>
          )}
        </article>
      ))}
      {data && !data.alerts.length && (
        <Empty title={tr('해당 특이사항이 없습니다')} />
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
