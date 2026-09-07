'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback } from '@/components/shared/controls';
import type { ConsolDetail } from '@/domain/consols/types';
import { consolStatuses } from '@/domain/consols/types';
import { formatTime } from '@/domain/orders';
import { downloadCsv } from '@/features/settlement/export';
import { ConsolidationDialog } from '@/features/packing/consolidation-dialog';
import type { PackingExportPreview } from '@/domain/packing/types';
import { post, message } from '@/lib/api';
import { MemberEditor, StatusActions } from './actions';
import { CapacitySummaryCards } from '@/features/capacity/summary';
export function ConsolPanel({
  id,
  onUpdated,
  onMove,
}: {
  id: string;
  onUpdated: () => void;
  onMove: (flightId: string, orderIds: string[]) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const { data, error, refresh } = useBillingResource<ConsolDetail>(
    '/api/consols/' + id,
  );
  const [editing, setEditing] = useState(false),
    [packing, setPacking] = useState<PackingExportPreview | null>(null),
    [download, setDownload] = useState(''),
    [failure, setFailure] = useState(''),
    [busy, setBusy] = useState(false);
  const done = () => {
    setEditing(false);
    void refresh();
    onUpdated();
  };
  const active = data?.items.filter((i) => i.activeKey) || [];
  async function pack() {
    if (!data) return;
    setBusy(true);
    setFailure('');
    try {
      setPacking(
        await post<PackingExportPreview>('/api/packing-exports/preview', {
          scope: 'selected',
          consolId: data.consol.id,
          consolRevision: data.consol.revision,
          flightId: data.consol.flightId,
          orderIds: active.map((i) => i.orderId),
        }),
      );
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Feedback error={error || failure} />
      {data && (
        <details>
          <summary>{tr('항편 적재 현황')}</summary>
          <CapacitySummaryCards {...data.capacity} />
        </details>
      )}
      {!data && !error && <p>{tr('편성 정보를 불러오는 중…')}</p>}
      {data && (
        <>
          <h2>
            {data.consol.number} ·{' '}
            {tr(
              consolStatuses.find((s) => s.value === data.consol.status)?.label,
            )}
          </h2>
          <p>
            {data.flight.code} · {data.flight.origin} →{' '}
            {data.flight.destination} · {data.consol.provider}
          </p>
          <p>
            {tr('출발')}
            {formatTime(
              data.flight.departureAt,
              data.flight.timezone,
              locale,
            )}{' '}
            · {active.length}
            {tr('하우스 ·')}
            {active.reduce((n, i) => n + i.boxes, 0)}
            {tr('박스')}
          </p>
          <p>{data.consol.note}</p>
          <div className="billing-toolbar">
            {data.consol.status === 'draft' && (
              <button
                className="btn primary"
                onClick={() => setEditing(!editing)}
              >
                {tr('하우스 추가·제외')}
              </button>
            )}
            <button
              className="btn secondary"
              disabled={!active.length || busy}
              onClick={() => void pack()}
            >
              {tr('이 콘솔 취합패킹')}
            </button>
            <button
              className="btn secondary"
              disabled={!active.length || data.consol.status === 'loaded'}
              onClick={() =>
                onMove(
                  data.consol.flightId,
                  active.map((i) => i.orderId),
                )
              }
            >
              {tr('다음 항편으로 이월')}
            </button>
            <button
              className="btn secondary"
              onClick={() =>
                downloadCsv(tr('콘솔편성_') + data.consol.number + '.csv', [
                  [
                    tr('콘솔'),
                    tr('항편'),
                    tr('업체'),
                    tr('편성상태'),
                    tr('하우스'),
                    tr('화주'),
                    tr('박스'),
                    tr('접수kg'),
                    tr('편입일'),
                    tr('제외일'),
                    tr('제외사유'),
                  ],
                  ...data.items.map((i) => [
                    data.consol.number,
                    data.flight.code,
                    data.consol.provider,
                    data.consol.status,
                    i.reference,
                    i.merchantName,
                    i.boxes,
                    i.weight,
                    i.createdAt,
                    i.removedAt,
                    i.removeReason,
                  ]),
                ])
              }
            >
              {tr('편성 CSV')}
            </button>
            <button
              className="btn secondary"
              onClick={() => {
                setEditing(false);
                void refresh();
              }}
            >
              {tr('새로고침')}
            </button>
          </div>
          {download && (
            <a
              className="btn primary"
              href={'/api/packing-exports/' + download}
              download
            >
              {tr('생성한 취합패킹 다운로드')}
            </a>
          )}
          {editing && data.consol.status === 'draft' && (
            <MemberEditor
              key={data.consol.revision}
              consol={data.consol}
              items={data.items}
              onDone={done}
            />
          )}
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th>{tr('하우스 / 화주')}</th>
                  <th>{tr('박스 / 입고')}</th>
                  <th>{tr('패킹')}</th>
                  <th>{tr('편성 상태')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.id}>
                    <th>
                      {i.reference}
                      <small>{i.merchantName}</small>
                    </th>
                    <td>
                      {i.boxes} / {i.receivedCount}
                    </td>
                    <td>
                      {i.packingRevision
                        ? tr('확정본 보관')
                        : tr('편성 확정 시 보관')}
                    </td>
                    <td>
                      {i.activeKey ? tr('현재 편성') : tr('제외')}
                      {i.removedAt && (
                        <small>
                          {formatTime(i.removedAt, undefined, locale)} ·{' '}
                          {i.removeReason}
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.items.length && (
            <p className="empty-small">
              {tr('하우스를 추가해 편성을 시작하세요.')}
            </p>
          )}
          {data.consol.status !== 'void' && (
            <StatusActions
              key={data.consol.revision}
              consol={data.consol}
              onDone={done}
            />
          )}
          <details className="cost-section">
            <summary>
              {tr('편성 변경 이력 ·')}
              {data.events.length}
              {tr('건')}
            </summary>
            {data.events.map((e) => (
              <p key={e.id}>
                {formatTime(e.createdAt, undefined, locale)} · {e.actorName} ·{' '}
                {e.action}
                <br />
                {e.reason}
              </p>
            ))}
          </details>
        </>
      )}
      {packing && (
        <ConsolidationDialog
          initial={packing}
          onClose={() => setPacking(null)}
          onCreated={(id) => {
            setPacking(null);
            setDownload(id);
          }}
        />
      )}
    </>
  );
}
