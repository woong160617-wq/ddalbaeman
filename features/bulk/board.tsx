'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { DirectoryPicker } from '@/features/costs/shared';
import { Feedback, Field, Choice } from '@/components/shared/controls';
import { api, post, message } from '@/lib/api';
import type { BulkDetail } from '@/domain/bulk';
import { formatMoney, type Currency } from '@/domain/money';
import { downloadCsv } from '@/features/settlement/export';
import { formatTime } from '@/domain/orders';
import { MappingPicker } from '@/features/mappings/picker';
import type { MappingProfile } from '@/domain/mappings/types';
import { MappingSummary } from '@/features/mappings/summary';
function BulkPreview({
  id,
  onDone,
  onOrder,
}: {
  id: string;
  onDone: () => void;
  onOrder: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const {
      data,
      error: loadError,
      refresh,
    } = useBillingResource<BulkDetail>('/api/bulk-orders/' + id),
    [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [progress, setProgress] = useState('');
  const eligible =
    data?.rows.filter((r) => ['valid', 'failed'].includes(r.status)) || [];
  async function commit() {
    setBusy(true);
    setError('');
    try {
      for (let i = 0; i < selected.length; i += 10) {
        await post('/api/bulk-orders/' + id, {
          rowIds: selected.slice(i, i + 10),
        });
        setProgress(
          Math.min(i + 10, selected.length) +
            ' / ' +
            selected.length +
            '행 처리',
        );
      }
      setSelected([]);
      void refresh();
      onDone();
    } catch (e) {
      setError(message(e));
      void refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>{data?.batch.filename || tr('접수 미리보기')}</h2>
      <p>
        {tr(
          '운임과 오류를 확인한 뒤 접수할 행을 선택하세요. 오류 행은 파일을 수정해 다시 올립니다. 처리 도중 화면을 닫아도 저장된 파일 이력에서 이어갈 수 있습니다.',
        )}
      </p>
      <Feedback error={error || loadError} success={progress} />
      {data?.batch.mappingSnapshot && (
        <details>
          <summary>{tr('양식 버전')}</summary>
          <MappingSummary snapshot={data.batch.mappingSnapshot} />
        </details>
      )}
      <div className="billing-toolbar">
        <button
          className="btn secondary"
          disabled={busy}
          onClick={() => setSelected(eligible.map((r) => r.id))}
        >
          {tr('접수 가능 행 전체 선택')}
        </button>
        <button
          className="btn primary"
          disabled={busy || !selected.length}
          onClick={() => void commit()}
        >
          {tr('선택')}
          {selected.length}
          {tr('행 확정 접수')}
        </button>
        <button
          className="btn secondary"
          disabled={!data || busy}
          onClick={() =>
            data &&
            downloadCsv(tr('일괄접수결과.csv'), [
              [
                tr('행'),
                tr('참조번호'),
                tr('오더번호'),
                tr('통화'),
                tr('상태'),
                tr('오류'),
              ],
              ...data.rows.map((r) => [
                r.rowNumber,
                r.externalRef,
                r.orderId,
                r.currency,
                r.status,
                r.error,
              ]),
            ])
          }
        >
          {tr('결과 CSV')}
        </button>
      </div>
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('선택')}</th>
              <th>{tr('행 / 참조번호')}</th>
              <th>{tr('예상 운임')}</th>
              <th>{tr('결과')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={r.rowNumber + tr('행 선택')}
                    disabled={busy || !['valid', 'failed'].includes(r.status)}
                    checked={selected.includes(r.id)}
                    onChange={(e) =>
                      setSelected((s) =>
                        e.target.checked
                          ? [...s, r.id]
                          : s.filter((x) => x !== r.id),
                      )
                    }
                  />
                </td>
                <th>
                  {r.rowNumber} · {r.externalRef}
                </th>
                <td>{formatMoney(r.amount, r.currency as Currency, locale)}</td>
                <td>
                  {r.status === 'done' ? (
                    <button
                      className="text-button"
                      onClick={() => onOrder(r.orderId)}
                    >
                      {tr('접수 완료')}
                    </button>
                  ) : r.status === 'valid' ? (
                    tr('접수 가능')
                  ) : r.status === 'invalid' ? (
                    tr('파일 수정 필요')
                  ) : (
                    tr('재확인 필요')
                  )}
                  <small>{tr(r.error)}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function BulkBoard({
  admin,
  onUpdated,
  merchants,
  onOrder,
}: {
  admin: boolean;
  onUpdated: () => void;
  onOrder: (id: string) => void;
  merchants: {
    id: string;
    name: string;
  }[];
}) {
  const { t: tr, locale } = useAppLocale();
  const [merchant, setMerchant] = useState({ id: '', name: '' }),
    [flight, setFlight] = useState({ id: '', name: '' }),
    [file, setFile] = useState<File | null>(null),
    [mapping, setMapping] = useState<MappingProfile | null>(null),
    [selected, setSelected] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [page, setPage] = useState(0);
  const { data, refresh } = useBillingResource<{
    rows: {
      id: string;
      filename: string;
      count: number;
      completed: number;
      createdAt: string;
    }[];
  }>('/api/bulk-orders?page=' + page);
  return (
    <section className="billing-page">
      <h1>{tr('엑셀 오더 일괄 접수')}</h1>
      <p>
        {tr(
          '전용 양식으로 최대 100건을 미리 확인하고 접수합니다. 파일 하나는 같은 화주와 항편을 사용하며 KRW·CNY·USD·VND를 지원합니다.',
        )}
      </p>
      <a className="btn secondary" href="/api/bulk-orders/template" download>
        {tr('전용 엑셀 양식 다운로드')}
      </a>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!file) return;
          setBusy(true);
          setError('');
          try {
            const f = new FormData();
            f.append('file', file);
            f.append('requestId', crypto.randomUUID());
            f.append('flightId', flight.id);
            if (admin) f.append('merchantId', merchant.id);
            if (mapping) {
              f.append('mappingId', mapping.id);
              f.append('mappingRevision', mapping.revision);
            }
            const r = await api<{
              id: string;
            }>('/api/bulk-orders', { method: 'POST', body: f });
            setSelected(r.id);
            void refresh();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset className="cost-grid" disabled={busy}>
          {admin && (
            <Choice
              label={tr('화주')}
              value={merchant.id}
              onChange={(v) => {
                setMapping(null);
                setMerchant({
                  id: v,
                  name: merchants.find((m) => m.id === v)?.name || v,
                });
              }}
              items={merchants.map((m) => ({ value: m.id, label: m.name }))}
            />
          )}
          <DirectoryPicker kind="flight" value={flight} onChange={setFlight} />
          <Field label={tr('작성한 엑셀 파일')}>
            <input
              type="file"
              accept=".xlsx"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </Field>
          <button
            className="btn primary"
            disabled={!file || !flight.id || (admin && !merchant.id)}
          >
            {busy ? tr('검증 중…') : tr('오류·운임 미리보기')}
          </button>
        </fieldset>
        {(!admin || merchant.id) && (
          <MappingPicker
            key={merchant.id}
            kind="order_import"
            ownerId={merchant.id}
            file={file}
            value={mapping}
            onChange={setMapping}
            disabled={busy}
          />
        )}
      </form>
      <Feedback error={tr(error)} />
      {selected && (
        <BulkPreview
          key={selected}
          id={selected}
          onOrder={onOrder}
          onDone={() => {
            onUpdated();
            void refresh();
          }}
        />
      )}
      <h2>{tr('파일별 접수 이력')}</h2>
      {data?.rows.map((r) => (
        <p key={r.id}>
          <button className="text-button" onClick={() => setSelected(r.id)}>
            {r.filename}
          </button>{' '}
          · {r.completed}/{r.count}
          {tr('건 ·')}
          {formatTime(r.createdAt, undefined, locale)}
        </p>
      ))}
      <div className="button-row">
        <button
          className="btn secondary"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>
          {page + 1}
          {tr('페이지')}
        </span>
        <button
          className="btn secondary"
          disabled={(data?.rows.length || 0) < 30}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
    </section>
  );
}
