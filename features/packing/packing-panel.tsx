'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { lanes, laneOf } from '@/domain/customs/trade';
import { useEffect, useState } from 'react';
import type { Order } from '@/domain/types';
import type {
  PackingDetail,
  PackingDocument,
  PackingTotals as Totals,
} from '@/domain/packing/types';
import { formatTime } from '@/domain/orders';
import { useLiveResource } from '@/hooks/use-live-resource';
import { api, message } from '@/lib/api';
import { Feedback, Field } from '@/components/shared/controls';
import { PackingTotals } from './packing-totals';
import { PackingTable } from './packing-table';
type Preview = {
  document: PackingDocument;
  totals: Totals;
  warnings: string[];
};
export function PackingPanel({
  order,
  onEditingChange,
  onUpdated,
}: {
  order: Order;
  onEditingChange?: (editing: boolean) => void;
  onUpdated: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [lane, setLane] = useState('local');
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState<Preview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [reason, setReason] = useState(''),
    [requestId, setRequest] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<PackingDetail>(
    `/api/orders/${order.id}/packing`,
    !file && !busy,
  );
  useEffect(() => {
    onEditingChange?.(!!file || busy);
    return () => onEditingChange?.(false);
  }, [file, busy, onEditingChange]);
  function discard() {
    setFile(null);
    setPreview(null);
    setReason('');
    setError('');
    void refresh();
  }
  async function check(upload: File) {
    setError('');
    setSuccess('');
    setBusy(true);
    setFile(upload);
    setRequest(crypto.randomUUID());
    setPreview(null);
    try {
      if (upload.size > 1024 * 1024)
        throw Error(tr('전용 패킹 엑셀은 1MB 이하로 올려 주세요.'));
      const body = new FormData();
      body.append('file', upload);
      body.append('mode', 'preview');
      setPreview(
        await api<Preview>(`/api/orders/${order.id}/packing`, {
          method: 'POST',
          body,
        }),
      );
    } catch (e) {
      setError(message(e));
      setFile(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="packing-panel">
      <header>
        <h3>{tr('전용 패킹리스트')}</h3>
        <p>{tr('양식 다운로드 → 박스·품목 입력 → 업로드 확인 → 저장')}</p>
      </header>
      <Feedback error={error || loadError} success={tr(success)} />
      {data && (
        <>
          <div className="trade-band">
            <Field label={tr('벤더용 양식 · 출발국 → 도착국')}>
              <select value={lane} onChange={(e) => setLane(e.target.value)}>
                <option value="local">{tr('국내 배송')}</option>
                {lanes.map((l) => (
                  <option key={l} value={l}>
                    {l.replace('-', ' → ')}
                  </option>
                ))}
              </select>
            </Field>
            <a
              className="btn primary"
              href={
                '/api/orders/' + order.id + '/packing/template?lane=' + lane
              }
            >
              {tr('벤더용 엑셀 받기')}
            </a>
            <p>
              {tr(
                '수취인 연락처와 주소를 제외합니다. 국제 배송은 패킹 저장과 전량 인수 후 통관 초안이 생성됩니다.',
              )}
            </p>
            {data.document && (
              <strong>
                {tr('현재 패킹')} ·{' '}
                {data.document.trade
                  ? laneOf(data.document)
                  : tr(data.document.localVendor ? '국내 배송' : '일반 패킹')}
              </strong>
            )}
          </div>
          <div className="button-row">
            <a
              className="btn"
              href={`/api/orders/${order.id}/packing/template`}
            >
              {data.current
                ? tr('현재 패킹 엑셀 내려받기')
                : tr('이 오더 전용 양식 다운로드')}
            </a>
            {data.current && (
              <a
                className="text-button"
                href={`/api/orders/${order.id}/packing/template?fresh=1`}
              >
                {tr('빈 양식')}
              </a>
            )}
          </div>
          <p className="help-text">
            {tr(
              '총중량·순중량은 kg, 규격은 cm입니다. QR 박스번호별로 입력하세요. 저장한 전용 패킹이 관리자 취합에 반영됩니다.',
            )}
          </p>
          {data.canEdit && !file && (
            <label className="upload-zone">
              <strong>
                {busy
                  ? tr('양식을 확인하고 있습니다…')
                  : tr('작성한 전용 패킹 .xlsx 업로드')}
              </strong>
              <span>{tr('1MB · 최대 300박스 / 500품목')}</span>
              <input
                type="file"
                accept=".xlsx"
                disabled={busy}
                aria-label={tr('전용 패킹 업로드')}
                onChange={(e) => {
                  const upload = e.target.files?.[0];
                  e.target.value = '';
                  if (upload) void check(upload);
                }}
              />
            </label>
          )}
          {!data.canEdit && (
            <p className="packing-note">
              {tr(
                '콘솔 확정·취소·배송 완료 또는 항편 출발로 수정이 제한되었습니다. 콘솔 확정 건은 관리자에게 편성 재개를 요청하세요. 기존 패킹은 조회·다운로드할 수 있습니다.',
              )}
            </p>
          )}
          {file && (
            <div className="packing-preview">
              <h4>
                {file.name}
                {tr('· 저장 전 확인')}
              </h4>
              {preview && (
                <>
                  <div className="notice warning">
                    <strong>
                      {preview.document.trade
                        ? laneOf(preview.document) +
                          ' · ' +
                          preview.document.trade.currency
                        : tr(
                            preview.document.localVendor
                              ? '국내 배송'
                              : '일반 패킹',
                          )}
                    </strong>
                    {preview.document.trade && (
                      <p>
                        {tr('송장번호')}{' '}
                        {preview.document.trade.invoiceNo || '—'} · {tr('단가')}{' '}
                        {preview.document.trade.prices.filter(Boolean).length}/
                        {preview.document.items.length}
                      </p>
                    )}
                  </div>
                  <PackingTotals totals={preview.totals} />
                  {preview.warnings.map((w) => (
                    <p key={w} className="packing-note">
                      {w}
                    </p>
                  ))}
                  <PackingTable document={preview.document} />
                  {data.current && (
                    <Field label={tr('패킹 수정 사유')}>
                      <textarea
                        required
                        maxLength={500}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        disabled={busy}
                      />
                    </Field>
                  )}
                </>
              )}
              <div className="button-row">
                <button className="btn" disabled={busy} onClick={discard}>
                  {tr('돌아가기')}
                </button>
                <button
                  className="btn primary"
                  disabled={
                    !preview || busy || (!!data.current && !reason.trim())
                  }
                  onClick={async () => {
                    if (!file) return;
                    if (
                      data.document &&
                      preview &&
                      laneOf(data.document) !== laneOf(preview.document) &&
                      !window.confirm(
                        tr('배송 구간이 바뀝니다. 패킹을 교체할까요?'),
                      )
                    )
                      return;
                    setBusy(true);
                    setError('');
                    try {
                      const body = new FormData();
                      body.append('file', file);
                      body.append('mode', 'save');
                      body.append('requestId', requestId);
                      body.append('revision', data.current?.id || '');
                      body.append('reason', reason);
                      await api(`/api/orders/${order.id}/packing`, {
                        method: 'POST',
                        body,
                      });
                      setFile(null);
                      setPreview(null);
                      setReason('');
                      setSuccess(
                        '패킹을 저장했습니다. 관리자 취합에 반영됩니다.',
                      );
                      void refresh();
                      onUpdated();
                    } catch (e) {
                      setError(message(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? tr('처리 중…') : tr('내용 확인 · 패킹 저장')}
                </button>
              </div>
            </div>
          )}
          {!file && data.current && data.document && (
            <>
              <PackingTotals totals={data.current} />
              {data.warnings.map((w) => (
                <p className="packing-note" key={w}>
                  {w}
                </p>
              ))}
              <PackingTable document={data.document} />
            </>
          )}
          {!data.current && !file && (
            <p className="empty-small">
              {tr('아직 저장된 전용 패킹이 없습니다.')}
            </p>
          )}
          {!!data.history.length && (
            <details className="packing-history">
              <summary>{tr('원본 · 수정 이력 (최근 20회)')}</summary>
              {data.history.map((r) => (
                <a href={`/api/orders/${order.id}/packing/${r.id}`} key={r.id}>
                  <strong>
                    {r.sourceName}
                    {r.id === data.current?.id ? tr(' · 현재 적용') : ''}
                  </strong>
                  <small>
                    {formatTime(r.createdAt, undefined, locale)} · {r.actorName}{' '}
                    · {r.reason || tr('최초 등록')}
                    {tr('· 원본 다운로드')}
                  </small>
                </a>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
