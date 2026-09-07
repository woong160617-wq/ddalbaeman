'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import type { Hub } from '@/domain/types';
import type { WarehouseBin, Stocktake, InventoryRow } from '@/domain/warehouse';
import { CodeReader } from '@/features/qr/code-reader';
import { StocktakePanel } from './stocktake-panel';
import { WarehouseHistory } from './history';
import { formatTime } from '@/domain/orders';
import { downloadCsv } from '@/features/settlement/export';
interface Data {
  bins: WarehouseBin[];
  rows: InventoryRow[];
  total: number;
  pageSize: number;
  counts: Stocktake[];
}
export function WarehouseBoard({
  hubs,
  onOrder,
}: {
  hubs: Hub[];
  onOrder: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [hub, setHub] = useState(hubs[0]?.id || ''),
    [binId, setBinId] = useState(''),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [countPage, setCountPage] = useState(0),
    [waiting, setWaiting] = useState('0'),
    [action, setAction] = useState('place'),
    [code, setCode] = useState(''),
    [name, setName] = useState(''),
    [note, setNote] = useState(''),
    [selectedCount, setSelectedCount] = useState(''),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  const params = new URLSearchParams({
    hubId: hub,
    binId,
    q,
    page: String(page),
    countPage: String(countPage),
    waiting,
  });
  const [history, setHistory] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<Data>('/api/warehouse?' + params);
  const bin = data?.bins.find((b) => b.id === binId),
    zone = hubs.find((h) => h.id === hub)?.timezone || 'Asia/Seoul';
  async function run(d: Record<string, unknown>) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await post<{ id: string }>('/api/warehouse', {
        ...d,
        requestId: crypto.randomUUID(),
      });
      await refresh();
      if (d.action === 'history') setHistory(result.id);
      else setSuccess(tr('저장했습니다.'));
      if (d.action === 'start_count') setSelectedCount(result.id);
      return result;
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="billing-page">
      <h1>{tr('창고 위치 · 재고 실사')}</h1>
      <Feedback error={error || loadError} />
      {success && <output>{success}</output>}
      <Choice
        label={tr('입고지')}
        value={hub}
        onChange={(v) => {
          setHub(v);
          setBinId('');
          setSelectedCount('');
          setPage(0);
        }}
        items={hubs.map((h) => ({ value: h.id, label: h.name }))}
      />
      <section className="panel">
        <h2>{tr('선반 등록')}</h2>
        <div className="form-grid">
          <Field label={tr('선반 코드 (예: A-01-02)')}>
            <input
              value={code}
              maxLength={40}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Field label={tr('위치 설명')}>
            <input
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <button
          className="btn"
          disabled={busy || !code.trim() || !name.trim() || !hub}
          onClick={() => void run({ action: 'bin', hubId: hub, code, name })}
        >
          {tr('선반 등록')}
        </button>
      </section>
      <section className="panel">
        <h2>{tr('박스 위치 · 이동')}</h2>
        <Choice
          label={tr('선반 선택')}
          value={binId}
          onChange={(v) => {
            setBinId(v);
            setPage(0);
          }}
          items={[
            { value: '', label: tr('전체 선반') },
            ...(data?.bins || []).map((b) => ({
              value: b.id,
              label:
                b.code +
                ' · ' +
                b.name +
                ' · ' +
                b.boxes +
                tr('박스') +
                (b.openCount ? ' · ' + tr('실사 중') : ''),
            })),
          ]}
        />
        <CodeReader
          label={tr('선반 QR로 선택')}
          disabled={busy}
          onCode={(value) => {
            const token = value.startsWith('DDALBAE:BIN:')
              ? value.slice(12)
              : '';
            const selected = data?.bins.find((b) => b.qrToken === token);
            if (selected) {
              setBinId(selected.id);
              setPage(0);
              setError('');
            } else setError(tr('현재 입고지의 선반 QR이 아닙니다.'));
          }}
        />
        {bin && (
          <div className="button-row">
            <a
              className="btn"
              href={
                '/warehouse/labels?hubId=' +
                encodeURIComponent(hub) +
                '&binId=' +
                encodeURIComponent(bin.id)
              }
              target="_blank"
              rel="noreferrer"
            >
              {tr('선반 QR 스티커 출력')}
            </a>
            <button
              className="btn"
              disabled={busy || !!bin.boxes || !!bin.openCount}
              onClick={() =>
                void run({
                  action: 'bin',
                  id: bin.id,
                  hubId: hub,
                  code: bin.code,
                  name: bin.name,
                  revision: bin.revision,
                  active: !bin.active,
                })
              }
            >
              {tr(bin.active ? '빈 선반 사용 중지' : '선반 사용 재개')}
            </button>
          </div>
        )}
        <Choice
          label={tr('위치 작업')}
          value={action}
          onChange={setAction}
          items={[
            { value: 'place', label: tr('선반 배치·이동') },
            { value: 'release', label: tr('창고 반출 기록') },
          ]}
        />
        <Field label={tr('이동·반출 사유 또는 실사 사유')}>
          <input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <CodeReader
          label={tr('입고 완료한 박스 QR')}
          disabled={
            busy || !note.trim() || (action === 'place' && !bin?.active)
          }
          onCode={(value) => void run({ action, code: value, binId, note })}
        />
        <p>
          {tr(
            '입고 스캔 후 배치합니다. 반출은 위치 대장에서 제거하는 기록이며 항편 탑재·배송 완료와 별도로 관리됩니다.',
          )}
        </p>
        <button
          className="btn"
          disabled={busy || !bin?.active || !!bin.openCount || !note.trim()}
          onClick={() => void run({ action: 'start_count', binId, note })}
        >
          {tr('선택 선반 실사 시작')}
        </button>
      </section>
      <section className="panel">
        <h2>{tr('선반 재고 대장')}</h2>
        <div className="form-grid">
          <Field label={tr('오더·화주 검색')}>
            <input
              value={q}
              maxLength={100}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
          </Field>
          <Choice
            label={tr('재고 범위')}
            value={waiting}
            onChange={(v) => {
              setWaiting(v);
              setPage(0);
            }}
            items={[
              { value: '0', label: tr('위치 대장 전체') },
              { value: '1', label: tr('미출고 잔량') },
            ]}
          />
        </div>
        <p>
          {tr('전체')} {data?.total || 0} {tr('박스')} ·{' '}
          {tr(
            '반출하지 않은 위치 기록입니다. 출발·배송 완료 건은 실물 확인 후 위치를 정리하세요.',
          )}
        </p>
        <button
          className="btn"
          onClick={() =>
            downloadCsv('warehouse-page.csv', [
              [
                tr('오더'),
                tr('박스'),
                tr('화주'),
                tr('선반'),
                tr('배치 시각'),
                tr('항편'),
              ],
              ...(data?.rows || []).map((r) => [
                r.reference,
                r.parcel,
                r.merchantName,
                r.binCode,
                r.placedAt,
                r.flightCode || '',
              ]),
            ])
          }
        >
          {tr('현재 페이지 CSV')}
        </button>
        <div className="billing-table-wrap">
          <table className="billing-table">
            <thead>
              <tr>
                <th>{tr('오더 / 박스')}</th>
                <th>{tr('화주')}</th>
                <th>{tr('선반')}</th>
                <th>{tr('배치 시각')}</th>
                <th>{tr('항편')}</th>
                <th>{tr('이력')}</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows.map((r) => (
                <tr key={r.orderId + ':' + r.parcel}>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => onOrder(r.orderId)}
                    >
                      {r.reference} / {r.parcel}
                    </button>
                  </td>
                  <td>{r.merchantName}</td>
                  <td>{r.binCode}</td>
                  <td>{formatTime(r.placedAt, zone, locale)}</td>
                  <td>
                    {r.flightCode || '—'}
                    {r.delivered
                      ? tr(' · 배송 완료 — 위치 확인')
                      : r.flightStatus === 'departed'
                        ? tr(' · 출발 — 위치 확인')
                        : ''}
                  </td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => setHistory(r.orderId)}
                    >
                      {tr('이동 이력')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
            disabled={!data || (page + 1) * data.pageSize >= data.total}
            onClick={() => setPage(page + 1)}
          >
            {tr('다음')}
          </button>
        </div>
      </section>
      {history && <WarehouseHistory key={history} id={history} zone={zone} />}
      <h2>{tr('선반 실사 이력')}</h2>
      <CodeReader
        label={tr('반출 박스도 QR로 이동 이력 조회')}
        disabled={busy}
        onCode={(value) => void run({ action: 'history', code: value })}
      />
      <div className="button-row">
        <button
          className="btn"
          disabled={!countPage}
          onClick={() => setCountPage(countPage - 1)}
        >
          {tr('이전')}
        </button>
        <span>{countPage + 1}</span>
        <button
          className="btn"
          disabled={!data || data.counts.length < 30}
          onClick={() => setCountPage(countPage + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {data?.counts.map((c) => (
        <article className="panel" key={c.id}>
          <button
            className="text-button"
            onClick={() => setSelectedCount(c.id)}
          >
            {c.binCode} · {tr(c.status === 'open' ? '진행 중' : '마감 완료')} ·{' '}
            {formatTime(c.createdAt, zone, locale)}
          </button>
          <p>
            {tr('미확인 박스')} {c.missing} · {tr('예상 외 박스')}{' '}
            {c.unexpected} · {c.createdName}
          </p>
        </article>
      ))}
      {selectedCount && (
        <StocktakePanel
          key={selectedCount}
          id={selectedCount}
          onUpdated={() => void refresh()}
        />
      )}
    </section>
  );
}
