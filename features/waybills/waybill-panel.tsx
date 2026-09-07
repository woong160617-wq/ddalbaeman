'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import type { WaybillDetail, WaybillFields } from '@/domain/waybills/types';
import { useLiveResource } from '@/hooks/use-live-resource';
import { post, message } from '@/lib/api';
import { Feedback, Field } from '@/components/shared/controls';
import { WaybillForm } from './waybill-form';
export function WaybillPanel({
  id,
  onUpdated,
  onEditingChange,
}: {
  id: string;
  onUpdated?: () => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<WaybillDetail>(`/api/orders/${id}/waybill`, false);
  const [draft, setDraft] = useState<WaybillFields | null>(null),
    [base, setBase] = useState<WaybillDetail | null>(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId, setRequest] = useState('');
  useEffect(() => {
    onEditingChange?.(!!draft || busy);
    return () => onEditingChange?.(false);
  }, [draft, busy, onEditingChange]);
  if (!data) return <Feedback error={loadError} />;
  function edit() {
    setBase(data!);
    setDraft({ ...data!.fields });
    setRequest(crypto.randomUUID());
    setReason('');
    setError('');
  }
  return (
    <section className="waybill-panel">
      <h2>{tr('스티커 B/L')}</h2>
      <p>{tr('발송인·수하인·품명·수량을 확인한 뒤 발행하세요.')}</p>
      <Feedback error={error || loadError} />
      {!draft && (
        <>
          <div className="waybill-summary">
            <b>
              {data.fields.senderName} → {data.fields.recipientName}
            </b>
            <p>
              {data.fields.goods} ·{' '}
              {data.revision || data.legacy
                ? `${data.fields.quantity} ${data.fields.unit}`
                : tr('품목 수량 확인 필요')}
            </p>
            <p>
              {data.boxes}
              {tr('박스 ·')}
              {data.weight}kg · {data.reference}
            </p>
          </div>
          <div className="button-row">
            {data.canEdit && (
              <button className="btn primary" onClick={edit}>
                {data.revision ? tr('B/L 내용 수정') : tr('B/L 작성 · 발행')}
              </button>
            )}
            {(data.revision || data.legacy) && data.status !== 'cancelled' && (
              <a className="btn primary" href={`/labels/${id}/print`}>
                {tr('스티커 출력 · 재출력')}
              </a>
            )}
          </div>
          {!data.canEdit && (
            <p className="help-text">
              {tr(
                '입고 시작 이후에는 발송 정보를 고정합니다. 이미 발행한 스티커는 재출력할 수 있습니다.',
              )}
            </p>
          )}
          {data.legacy && (
            <p className="packing-note">
              {tr(
                '기존 진행 건은 저장된 오더 정보로 출력합니다. 품목 수량이 없는 경우 박스 수량(BOX)으로 표시합니다.',
              )}
            </p>
          )}
        </>
      )}
      {draft && base && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await post(`/api/orders/${id}/waybill`, {
                ...draft,
                revision: base.revision,
                lastMutation: base.lastMutation,
                requestId,
                reason,
              });
              setDraft(null);
              setBase(null);
              refresh();
              onUpdated?.();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <WaybillForm value={draft} onChange={setDraft} disabled={busy} />
          <p className="help-text">
            {tr(
              '수량은 품목 수량입니다. 기존 오더의 박스 수·중량·운임은 유지됩니다. 수정한 수하인·전화·주소·품명은 오더와 트래킹에 함께 반영됩니다.',
            )}
          </p>
          {base.revision && (
            <Field label={tr('수정 사유')}>
              <input
                required
                maxLength={300}
                disabled={busy}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          )}
          <div className="button-row">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setBase(null);
                refresh();
              }}
            >
              {tr('돌아가기')}
            </button>
            <button className="btn primary" disabled={busy}>
              {busy ? tr('저장 중…') : tr('확인 · 스티커 B/L 발행')}
            </button>
          </div>
        </form>
      )}
      {!!data.history.length && (
        <details>
          <summary>{tr('발행 이력 · 최근 10회')}</summary>
          {data.history.map((h) => (
            <p key={h.id}>
              {new Date(h.createdAt).toLocaleString(locale)} · {h.actorName} ·{' '}
              {h.reason || tr('최초 발행')}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
