'use client';
import { tradeStage } from '@/domain/customs/trade';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Field, Feedback } from '@/components/shared/controls';
import { CustomsPanel } from './panel';
export function CustomsBoard({
  merchantId,
  onPacking,
}: {
  merchantId?: string;
  onPacking: (id: string) => void;
}) {
  const { t: tr } = useAppLocale(),
    [ready, setReady] = useState(false),
    [picked, setPicked] = useState<Record<string, string>>({}),
    [failure, setFailure] = useState(''),
    [busy, setBusy] = useState(false),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState(''),
    { data, error } = useLiveResource<{
      rows: {
        id: string;
        reference: string;
        merchantName: string;
        customerName: string;
        packingId: string;
        documents: number;
        pickedCount: number;
        boxes: number;
        status: string;
        lane: string;
        master: string;
        stamp: string;
        stale: number;
      }[];
      total: number;
    }>(
      '/api/customs?' +
        new URLSearchParams({
          q,
          ready: ready ? '1' : '0',
          page: String(page),
          ...(merchantId ? { merchantId } : {}),
        }),
    );
  async function download() {
    setBusy(true);
    setFailure('');
    try {
      const r = await fetch('/api/customs/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          picks: Object.entries(picked).map(([id, stamp]) => ({ id, stamp })),
        }),
      });
      if (!r.ok) throw Error(((await r.json()) as { error: string }).error);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await r.blob());
      link.download = 'customs-review-' + Date.now() + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : '다운로드 실패');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="billing-page">
      <h1>{tr('상업송장 · 통관 자료')}</h1>
      <div className="trade-band">
        <strong>
          {tr('통관 초안')} · {tr('검토용 · 세관에 전송되지 않습니다.')}
        </strong>
        <p>
          {tr(
            '국제 벤더 양식을 저장하고 모든 박스를 인수하면 자동으로 준비됩니다.',
          )}
        </p>
        <label>
          <input
            type="checkbox"
            checked={ready}
            onChange={(e) => {
              setReady(e.target.checked);
              setPage(0);
            }}
          />{' '}
          {tr('초안만 보기')}
        </label>
        <div className="button-row">
          <button
            className="btn"
            onClick={() => {
              const next = { ...picked };
              for (const r of data?.rows || [])
                if (r.stamp && !r.stale && Object.keys(next).length < 100)
                  next[r.id] = r.stamp;
              setPicked(next);
            }}
          >
            {tr('현재 페이지 선택')}
          </button>
          <button
            className="btn primary"
            disabled={busy || !Object.keys(picked).length}
            onClick={() => void download()}
          >
            {tr('통관 초안 취합 엑셀')} · {Object.keys(picked).length}/100
          </button>
          <button className="text-button" onClick={() => setPicked({})}>
            {tr('선택 해제')}
          </button>
        </div>
        <Feedback error={tr(failure)} />
      </div>
      <Field label={tr('운송장·업체·수하인 검색') + ' · Master'}>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
      </Field>
      <Feedback error={error} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {[
                '선택',
                '통관 초안',
                '운송장',
                '업체',
                '수하인',
                '패킹',
                '발행 송장',
              ].map((k) => (
                <th key={k}>{tr(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={r.reference}
                    disabled={
                      !r.stamp ||
                      !!r.stale ||
                      (!picked[r.id] && Object.keys(picked).length >= 100)
                    }
                    checked={!!picked[r.id]}
                    onChange={(e) => {
                      const next = { ...picked };
                      if (e.target.checked) next[r.id] = r.stamp;
                      else delete next[r.id];
                      setPicked(next);
                    }}
                  />
                </td>
                <td>
                  {r.lane && r.lane !== 'local' ? r.lane + ' · ' : ''}
                  {tr(
                    !r.packingId
                      ? '패킹 대기'
                      : r.lane &&
                          r.lane !== 'local' &&
                          !r.stamp &&
                          r.pickedCount === r.boxes
                        ? '처리 보류'
                        : tradeStage(
                            r.lane,
                            r.boxes,
                            r.pickedCount,
                            r.status,
                            !!r.stale,
                          ),
                  )}{' '}
                  · {r.pickedCount}/{r.boxes} {r.master}
                  {picked[r.id] && picked[r.id] !== r.stamp && (
                    <strong> {tr('재검토 필요')}</strong>
                  )}
                </td>
                <td>
                  <button
                    className="text-button"
                    onClick={() => setSelected(r.id)}
                  >
                    {r.reference}
                  </button>
                </td>
                <td>{r.merchantName}</td>
                <td>{r.customerName}</td>
                <td>{tr(r.packingId ? '등록' : '미등록')}</td>
                <td>{r.documents}</td>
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
        <span>
          {page + 1} · {data?.total || 0}
        </span>
        <button
          className="btn"
          disabled={(page + 1) * 30 >= (data?.total || 0)}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {selected && (
        <CustomsPanel
          key={selected}
          orderId={selected}
          onPacking={() => onPacking(selected)}
        />
      )}
    </section>
  );
}
