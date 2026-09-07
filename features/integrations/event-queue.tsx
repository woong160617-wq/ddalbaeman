'use client';
import { useState } from 'react';
import type { ExternalEvent } from '@/domain/integrations/types';
import { externalStageLabel } from '@/domain/integrations/types';
import { useAppLocale } from '@/features/i18n/provider';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback, Choice, Field } from '@/components/shared/controls';
import { Pages } from '@/features/costs/shared';
import { patch, post, message } from '@/lib/api';
const label = (s: string) =>
  ({
    pending: '반영 대기',
    applied: '추적 반영됨',
    failed: '재처리 필요',
    dismissed: '자료 철회',
  })[s] || s;
export function EventQueue({
  onHistory,
  onUpdated,
}: {
  onHistory: (id: string) => void;
  onUpdated: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [status, setStatus] = useState('all'),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [outcome, setOutcome] = useState<
      { id: string; status: string; error: string }[]
    >([]),
    [dismissing, setDismissing] = useState<ExternalEvent | null>(null),
    [reason, setReason] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useBillingResource<{
    rows: ExternalEvent[];
    total: number;
    counts: { status: string; n: number }[];
  }>(
    '/api/integrations/events?' +
      new URLSearchParams({ status, q, page: String(page) }),
  );
  return (
    <section>
      <h2>{tr('운송 자료 반영 · 재처리')}</h2>
      <p>
        {tr(
          '등록한 자료를 추적 화면에 반영합니다. 실패한 연결은 원인을 해결한 뒤 다시 처리하세요. 자동 API 수신이나 자동 재시도는 실행되지 않습니다.',
        )}
      </p>
      <div className="button-row">
        {data?.counts.map((c) => (
          <span key={c.status}>
            {tr(label(c.status))} {c.n}
          </span>
        ))}
      </div>
      <div className="cost-grid">
        <Choice
          label={tr('이벤트 상태')}
          value={status}
          items={['all', 'pending', 'failed', 'applied', 'dismissed'].map(
            (v) => ({ value: v, label: v === 'all' ? '전체' : label(v) }),
          )}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
            setSelected([]);
          }}
        />
        <input
          aria-label={tr('운송 자료 검색')}
          placeholder={tr('운송사·이벤트·운송장 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
            setSelected([]);
          }}
        />
      </div>
      <Feedback error={tr(error || loadError)} />
      <div className="button-row">
        <button className="btn" disabled={busy} onClick={() => void refresh()}>
          {tr('새로고침')}
        </button>
        <button
          className="btn primary"
          disabled={busy || !selected.length}
          onClick={async () => {
            setBusy(true);
            setError('');
            setOutcome([]);
            try {
              const r = await post<{ results: typeof outcome }>(
                '/api/integrations/process',
                { ids: selected },
              );
              setOutcome(r.results);
              setSelected([]);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
              void refresh();
              onUpdated();
            }
          }}
        >
          {tr('선택 자료 반영 · 재처리')} · {selected.length}/10
        </button>
      </div>
      {outcome.map((r) => (
        <p key={r.id}>
          {r.id.slice(0, 8)} · {tr(label(r.status))} · {tr(r.error)}
        </p>
      ))}
      <div className="packing-scroll">
        <table>
          <thead>
            <tr>
              {[
                '선택',
                '운송사',
                '이벤트 ID',
                '연결 대상',
                '발생 시각',
                '단계',
                '처리 상태',
                '시도',
                '처리',
              ].map((v) => (
                <th key={v}>{tr(v)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((e) => (
              <tr key={e.id}>
                <td>
                  <input
                    aria-label={tr('선택') + ' ' + e.externalId}
                    type="checkbox"
                    disabled={
                      busy ||
                      !['pending', 'failed'].includes(e.status) ||
                      (!selected.includes(e.id) && selected.length >= 10)
                    }
                    checked={selected.includes(e.id)}
                    onChange={(v) =>
                      setSelected(
                        v.target.checked
                          ? [...selected, e.id]
                          : selected.filter((id) => id !== e.id),
                      )
                    }
                  />
                </td>
                <td>{e.providerName}</td>
                <td>{e.externalId}</td>
                <td>
                  {e.refType} · {e.reference}
                  <small>
                    {e.location} · {e.note}
                  </small>
                </td>
                <td>
                  {e.occurredAt}
                  <small>
                    {tr(
                      e.source === 'file'
                        ? '파일 등록 자료'
                        : '운영자 입력 자료',
                    )}
                  </small>
                </td>
                <td>{tr(externalStageLabel(e.stage))}</td>
                <td>
                  {tr(label(e.status))}
                  <small>{tr(e.error)}</small>
                </td>
                <td>{e.attempts}</td>
                <td>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => onHistory(e.id)}
                  >
                    {tr('이력')}
                  </button>
                  {e.status !== 'dismissed' && (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() => {
                        setDismissing(e);
                        setReason('');
                      }}
                    >
                      {tr('자료 철회')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pages
        page={page}
        total={data?.total || 0}
        onChange={(v) => {
          setPage(v);
          setSelected([]);
        }}
      />
      {dismissing && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await patch('/api/integrations/events', {
                id: dismissing.id,
                revision: dismissing.revision,
                requestId: crypto.randomUUID(),
                reason,
              });
              setDismissing(null);
              void refresh();
              onUpdated();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <legend>
              {tr('자료 철회')} · {dismissing.externalId}
            </legend>
            <p>
              {tr(
                '추적 화면에서 제외하고 기존 업체 알림에 철회 표시를 남깁니다. 원문과 처리 이력은 보존됩니다.',
              )}
            </p>
            <Field label={tr('철회 사유')}>
              <input
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <button className="btn">{tr('철회 기록')}</button>
            <button
              className="btn"
              type="button"
              onClick={() => setDismissing(null)}
            >
              {tr('닫기')}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
