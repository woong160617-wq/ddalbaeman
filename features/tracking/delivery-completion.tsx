'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { Delivery } from '@/domain/tracking';
import type { SignatureStrokes } from '@/domain/signature';
import { validateSignature } from '@/domain/signature';
import { Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { SignaturePad } from './signature-pad';
export function DeliveryCompletion({
  delivery,
  onSaved,
  onCancel,
  availableParcels,
}: {
  delivery: Delivery;
  onSaved: () => void;
  onCancel: () => void;
  availableParcels?: number[];
}) {
  const { t: tr } = useAppLocale();
  const [recipientName, setName] = useState(''),
    [strokes, setStrokes] = useState<SignatureStrokes>([]),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  const [selected, setSelected] = useState(availableParcels || []);
  return (
    <form
      className="delivery-completion"
      onSubmit={async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
          validateSignature(strokes);
          await post(`/api/tracking/${delivery.orderId}/complete`, {
            recipientName,
            strokes,
            recipientConfirmed: confirmed,
            revision: delivery.revision,
            requestId,
            ...(availableParcels ? { parcels: selected } : {}),
          });
          onSaved();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <h3>{tr('수취 확인 · 배송 완료')}</h3>
        {availableParcels && (
          <div>
            <p>{tr('지금 실제 전달한 박스를 선택하세요.')}</p>
            {availableParcels.map((p) => (
              <label key={p} className="check-label">
                <input
                  type="checkbox"
                  checked={selected.includes(p)}
                  onChange={(e) =>
                    setSelected((s) =>
                      e.target.checked ? [...s, p] : s.filter((v) => v !== p),
                    )
                  }
                />
                {p}
                {tr('번 박스')}
              </label>
            ))}
          </div>
        )}
        <Field label={tr('실제 수취인 이름')}>
          <input
            required
            maxLength={100}
            autoComplete="off"
            value={recipientName}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <SignaturePad value={strokes} onChange={setStrokes} disabled={busy} />
        <label className="check-label">
          <input
            type="checkbox"
            required
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          {tr('수취인이 물품을 수령하고 직접 서명했음을 확인합니다.')}
        </label>
        <Feedback error={tr(error)} />
        <p className="help-text">
          {tr('완료 후 서명과 수취인 정보는 변경할 수 없습니다.')}
        </p>
        <div className="button-row">
          <button className="btn" type="button" onClick={onCancel}>
            {tr('돌아가기')}
          </button>
          <button
            className="btn primary"
            disabled={
              !confirmed || busy || (!!availableParcels && !selected.length)
            }
          >
            {busy ? tr('저장 중…') : tr('서명 첨부 · 배송 완료')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
