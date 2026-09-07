'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { usePollingResource } from '@/hooks/use-polling-resource';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { post, message } from '@/lib/api';
import { Field, Feedback, Choice } from '@/components/shared/controls';
import { Pages } from '@/features/costs/shared';
import { formatTime } from '@/domain/orders';
export function MonitorPulse({ onOpen }: { onOpen: () => void }) {
  const { t: tr } = useAppLocale();
  const { data, error } = usePollingResource<{ total: number }>(
    '/api/monitor',
    60000,
    true,
  );
  return (
    <button className="btn secondary" onClick={onOpen}>
      {error
        ? tr('자동 점검 연결 실패')
        : tr('자동 점검 · 미해결 {0}건', { '0': data?.total ?? '…' })}
    </button>
  );
}
const kinds: Record<string, string> = {
  cutoff: '마감 임박·미입고',
  stale: '운송 이벤트 정체',
  packing: '패킹 누락',
  rate: '요율 만료',
  contract: '계약 만료',
};
interface Flag {
  id: string;
  kind: string;
  entityId: string;
  reference: string;
  detail: string;
  status: string;
  note: string;
  revision: string;
  firstSeen: string;
}
export function MonitorBoard({ onOrder }: { onOrder: (id: string) => void }) {
  const { t: tr, locale } = useAppLocale();
  const [page, setPage] = useState(0),
    [status, setStatus] = useState('active'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<Flag | null>(null),
    [note, setNote] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useBillingResource<{
    rows: Flag[];
    total: number;
    settings: {
      revision: string;
      cutoffMinutes: number;
      staleHours: number;
      expiryHours: number;
      lastChecked: string;
    };
  }>('/api/monitor?' + new URLSearchParams({ page: String(page), status }));
  const { data: history } = useBillingResource<{
    rows: {
      id: string;
      action: string;
      note: string;
      actorName: string;
      createdAt: string;
    }[];
  }>(
    selected ? '/api/monitor?history=' + encodeURIComponent(selected.id) : null,
  );
  async function run(d: unknown) {
    setBusy(true);
    setError('');
    try {
      await post('/api/monitor', d);
      setSelected(null);
      void refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="billing-page">
      <h1>{tr('지연 · 누락 자동 점검')}</h1>
      <p>
        {tr(
          '관리 업무 화면이 열려 있는 동안 1분마다 점검합니다. 감지 조건이 해소되면 자동 해결하며 같은 경고를 중복 생성하지 않습니다.',
        )}
      </p>
      <p>
        {tr('마지막 점검')}
        {data?.settings.lastChecked
          ? formatTime(data.settings.lastChecked, undefined, locale)
          : tr('대기')}
      </p>
      <div className="billing-toolbar">
        <Choice
          label={tr('경고 상태')}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
          items={[
            { value: 'active', label: tr('미해결') },
            { value: 'resolved', label: tr('해결') },
            { value: 'all', label: tr('전체') },
          ]}
        />
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => void run({ action: 'check' })}
        >
          {tr('지금 점검')}
        </button>
        <button className="btn secondary" onClick={() => void refresh()}>
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={error || loadError} />
      {data && (
        <details>
          <summary>{tr('점검 기준 설정')}</summary>
          <form
            key={data.settings.revision}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run({
                action: 'settings',
                revision: data.settings.revision,
                cutoffMinutes: Number(f.get('cutoff')),
                staleHours: Number(f.get('stale')),
                expiryHours: Number(f.get('expiry')),
              });
            }}
          >
            <Field label={tr('마감 사전 경고(분)')}>
              <input
                name="cutoff"
                type="number"
                min={5}
                max={1440}
                defaultValue={data.settings.cutoffMinutes}
              />
            </Field>
            <Field label={tr('운송 정체(시간)')}>
              <input
                name="stale"
                type="number"
                min={1}
                max={720}
                defaultValue={data.settings.staleHours}
              />
            </Field>
            <Field label={tr('요율 사전 경고(시간)')}>
              <input
                name="expiry"
                type="number"
                min={1}
                max={720}
                defaultValue={data.settings.expiryHours}
              />
            </Field>
            <button className="btn primary" disabled={busy}>
              {tr('기준 저장')}
            </button>
          </form>
        </details>
      )}
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('구분 / 대상')}</th>
              <th>{tr('감지 내용')}</th>
              <th>{tr('상태')}</th>
              <th>{tr('처리')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.id}>
                <th>
                  {tr(kinds[r.kind])}
                  <small>{r.reference}</small>
                </th>
                <td>
                  {tr(r.detail)}
                  <small>{r.note}</small>
                </td>
                <td>
                  {r.status === 'resolved'
                    ? tr('해결')
                    : r.status === 'ack'
                      ? tr('처리 중')
                      : tr('미확인')}
                </td>
                <td>
                  <button
                    className="btn secondary"
                    onClick={() => {
                      setSelected(r);
                      setNote(r.note);
                    }}
                  >
                    {tr('이력·처리')}
                  </button>
                  {['cutoff', 'stale', 'packing'].includes(r.kind) && (
                    <button
                      className="text-button"
                      onClick={() => onOrder(r.entityId)}
                    >
                      {tr('오더 열기')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && !data.rows.length && <p>{tr('해당 조건의 경고가 없습니다.')}</p>}
      <Pages page={page} total={data?.total || 0} onChange={setPage} />
      {selected && (
        <section>
          <h2>{selected.reference}</h2>
          <Field label={tr('처리 메모')}>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
            />
          </Field>
          <button
            className="btn primary"
            disabled={busy || !note.trim() || selected.status === 'resolved'}
            onClick={() =>
              void run({
                action: 'ack',
                id: selected.id,
                revision: selected.revision,
                note,
                requestId: crypto.randomUUID(),
              })
            }
          >
            {tr('확인 · 처리 중')}
          </button>
          <button className="btn secondary" onClick={() => setSelected(null)}>
            {tr('닫기')}
          </button>
          {history?.rows.map((r) => (
            <p key={r.id}>
              {formatTime(r.createdAt, undefined, locale)} · {r.actorName} ·{' '}
              {tr(r.action)} · {r.note}
            </p>
          ))}
        </section>
      )}
    </section>
  );
}
