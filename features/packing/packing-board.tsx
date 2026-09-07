'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { PackingRow, PackingExportPreview } from '@/domain/packing/types';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Feedback, Empty } from '@/components/shared/controls';
import { SettlementFlightFilter } from '@/features/settlement/flight-filter';
import { post, message } from '@/lib/api';
import { ConsolidationDialog } from './consolidation-dialog';
import { ExportHistory } from './export-history';
export function PackingBoard({
  admin = false,
  merchantId,
  initialFlight = '',
  onOpen,
}: {
  admin?: boolean;
  merchantId?: string;
  initialFlight?: string;
  onOpen: (id: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const [page, setPage] = useState(0),
    [flightId, setFlight] = useState(initialFlight),
    [q, setQuery] = useState(''),
    [status, setStatus] = useState('all'),
    [selected, setSelected] = useState<string[]>([]),
    [preview, setPreview] = useState<PackingExportPreview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [created, setCreated] = useState(''),
    [historyRevision, setHistoryRevision] = useState(0);
  const params = new URLSearchParams({
    page: String(page),
    flightId,
    q,
    status,
    ...(merchantId ? { merchantId } : {}),
  });
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<{
    orders: PackingRow[];
    total: number;
  }>(`/api/packing?${params}`, !preview && !busy);
  function filter(fn: () => void) {
    fn();
    setPage(0);
    setSelected([]);
    setCreated('');
  }
  function choose(ids: string[]) {
    if (ids.length > 100) {
      setError('한 번에 최대 100건을 선택하세요.');
      return;
    }
    setSelected(ids);
    setError('');
  }
  async function prepare(scope: 'flight' | 'selected') {
    setBusy(true);
    setError('');
    setCreated('');
    try {
      setPreview(
        await post<PackingExportPreview>('/api/packing-exports/preview', {
          scope,
          flightId,
          orderIds: scope === 'selected' ? selected : [],
        }),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('패킹리스트')}</p>
          <h1>
            {admin ? tr('패킹 관리 · 콘솔사 취합') : tr('전용 패킹리스트')}
          </h1>
          <p>
            {admin
              ? tr(
                  '업체별 패킹을 확인하고 항편 또는 선택 건을 하나의 엑셀로 취합하세요.',
                )
              : tr(
                  '발송건을 열어 전용 양식을 내려받고, 작성한 엑셀을 업로드하세요.',
                )}
          </p>
        </div>
      </div>
      <div className="packing-toolbar">
        <SettlementFlightFilter
          value={flightId}
          onChange={(v) => filter(() => setFlight(v))}
          controlLabel={tr('패킹 항편')}
        />
        <label>
          {tr('업체·고객·운송장 검색')}
          <input
            value={q}
            maxLength={100}
            onChange={(e) => filter(() => setQuery(e.target.value))}
          />
        </label>
        <Choice
          label={tr('패킹 상태')}
          value={status}
          onChange={(v) => filter(() => setStatus(v))}
          items={[
            { value: 'all', label: tr('전체 패킹') },
            { value: 'missing', label: tr('패킹 미등록') },
            { value: 'ready', label: tr('패킹 저장 완료') },
          ]}
        />
        <button className="btn" onClick={refresh} disabled={busy}>
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={error || loadError} />
      {admin && (
        <div className="packing-selection">
          <strong>
            {tr('선택')}
            {selected.length}
            {tr('건')}
          </strong>
          <button
            className="btn small"
            disabled={!data}
            onClick={() =>
              choose([
                ...new Set([
                  ...selected,
                  ...(data?.orders.map((o) => o.id) || []),
                ]),
              ])
            }
          >
            {tr('현재 페이지 선택')}
          </button>
          <button className="text-button" onClick={() => setSelected([])}>
            {tr('선택 해제')}
          </button>
          <button
            className="btn"
            disabled={busy || !flightId}
            onClick={() => void prepare('flight')}
          >
            {tr('항편 전체 취합')}
          </button>
          <button
            className="btn primary"
            disabled={busy || !selected.length}
            onClick={() => void prepare('selected')}
          >
            {tr('선택 건 취합')}
          </button>
        </div>
      )}
      {created && (
        <div className="packing-download">
          <strong>{tr('취합 파일을 생성했습니다.')}</strong>
          <a className="btn primary" href={`/api/packing-exports/${created}`}>
            {tr('콘솔사 전달용 엑셀 다운로드 ↓')}
          </a>
        </div>
      )}
      <div className="packing-order-list">
        {data?.orders.map((o) => (
          <article className="packing-order-card" key={o.id}>
            {admin && (
              <input
                type="checkbox"
                aria-label={tr('{0} 취합 선택', { '0': o.reference })}
                checked={selected.includes(o.id)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...selected, o.id]
                      : selected.filter((id) => id !== o.id),
                  )
                }
              />
            )}
            <button onClick={() => onOpen(o.id)}>
              <header>
                <strong>{o.reference}</strong>
                <span
                  className={o.revision ? 'packing-ready' : 'packing-missing'}
                >
                  {o.revision ? tr('패킹 저장됨') : tr('패킹 미등록')}
                </span>
              </header>
              <h3>
                {o.merchantName} · {o.customerName}
              </h3>
              <p>
                {o.flightCode || tr('항편 미지정')} · {o.boxes}
                {tr('박스 ·')}{' '}
                {o.revision
                  ? tr('{0}품목 / {1}kg', {
                      '0': o.itemCount,
                      '1': (o.grossGrams || 0) / 1000,
                    })
                  : tr('접수 중량 {0}kg', { '0': o.weight })}
              </p>
              <footer>{tr('양식 · 업로드 · 패킹 확인 →')}</footer>
            </button>
          </article>
        ))}
      </div>
      {data && !data.orders.length && (
        <Empty
          title={tr('해당 발송건이 없습니다')}
          description={tr('오더를 접수하면 전용 양식을 내려받을 수 있습니다.')}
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
      {admin && (
        <ExportHistory
          key={flightId}
          flightId={flightId}
          revision={historyRevision}
        />
      )}{' '}
      {preview && (
        <ConsolidationDialog
          initial={preview}
          onClose={() => setPreview(null)}
          onCreated={(id) => {
            setPreview(null);
            setCreated(id);
            setHistoryRevision((r) => r + 1);
            refresh();
          }}
        />
      )}
    </section>
  );
}
