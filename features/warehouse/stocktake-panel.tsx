'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { CodeReader } from '@/features/qr/code-reader';
import { downloadCsv } from '@/features/settlement/export';
import type { Stocktake, StocktakeItem } from '@/domain/warehouse';
export function StocktakePanel({
  id,
  onUpdated,
}: {
  id: string;
  onUpdated: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<{
    count: Stocktake;
    rows: StocktakeItem[];
    summary: {
      expected: number;
      seen: number;
      missing: number;
      unexpected: number;
    };
  }>('/api/warehouse/counts/' + id);
  async function run(d: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      await post('/api/warehouse/counts/' + id, d);
      await refresh();
      onUpdated();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <Feedback error={loadError} />;
  return (
    <section className="panel">
      <h2>
        {data.count.binCode} · {tr('선반 실사')}
      </h2>
      <p>
        {tr(data.count.status === 'open' ? '진행 중' : '마감 완료')} ·{' '}
        {data.count.note}
      </p>
      <Feedback error={error || loadError} />
      <div className="stats-grid">
        {[
          ['대장 박스', data.summary.expected],
          ['스캔 박스', data.summary.seen],
          ['미확인 박스', data.summary.missing],
          ['예상 외 박스', data.summary.unexpected],
        ].map(([k, v]) => (
          <article className="panel" key={k}>
            <p>{tr(String(k))}</p>
            <h2>{v}</h2>
          </article>
        ))}
      </div>
      {data.count.status === 'open' ? (
        <>
          <p>
            {tr(
              '실사 중인 선반의 위치 이동은 잠깁니다. 모든 박스를 스캔한 뒤 차이를 확인하고 마감하세요.',
            )}
          </p>
          <CodeReader
            label={tr('실사할 박스 QR')}
            disabled={busy}
            onCode={(code) => void run({ action: 'scan', code })}
          />
          <Field label={tr('실사 결과와 마감 사유')}>
            <textarea
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <button
            className="btn primary"
            disabled={busy || !note.trim()}
            onClick={() => void run({ action: 'close', note })}
          >
            {tr('차이를 확인하고 실사 마감')}
          </button>
        </>
      ) : (
        <p>
          {data.count.closedName} · {data.count.closeNote}
        </p>
      )}
      <p>
        {tr(
          '실사 결과는 위치를 자동으로 바꾸지 않습니다. 마감 후 실제 위치를 확인해 이동·반출 기록을 남기세요.',
        )}
      </p>
      <button
        className="btn"
        onClick={() =>
          downloadCsv('stocktake-' + data.count.binCode + '.csv', [
            [
              tr('오더'),
              tr('박스'),
              tr('대장'),
              tr('스캔'),
              tr('확인자'),
              tr('확인 시각'),
            ],
            ...data.rows.map((r) => [
              r.reference,
              r.parcel,
              r.expected ? tr('예정') : tr('예상 외'),
              r.seen ? tr('확인') : tr('미확인'),
              r.seenBy,
              r.seenAt,
            ]),
          ])
        }
      >
        {tr('실사 결과 CSV')}
      </button>
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('오더')}</th>
              <th>{tr('박스')}</th>
              <th>{tr('실사 결과')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.slice(0, 200).map((r) => (
              <tr key={r.id}>
                <td>{r.reference}</td>
                <td>{r.parcel}</td>
                <td>
                  {tr(
                    !r.expected
                      ? '예상 외 박스'
                      : r.seen
                        ? '확인 완료'
                        : '미확인 박스',
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.length > 200 && (
        <p>{tr('화면은 앞 200개, CSV는 전체 결과를 제공합니다.')}</p>
      )}
    </section>
  );
}
