'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { claimKinds } from '@/domain/claims';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { ClaimOrderPicker, type ClaimOrderChoice } from './order-picker';
export function ClaimForm({ onCreated }: { onCreated: (id: string) => void }) {
  const { t: tr } = useAppLocale();
  const [order, setOrder] = useState<ClaimOrderChoice | null>(null),
    [parcels, setParcels] = useState<number[]>([]),
    [kind, setKind] = useState('damage'),
    [description, setDescription] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!order) return;
        setBusy(true);
        setError('');
        try {
          const r = await post<{
            id: string;
          }>('/api/claims', {
            requestId,
            orderId: order.id,
            kind,
            parcels,
            description,
          });
          onCreated(r.id);
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <ClaimOrderPicker
          value={order}
          onChange={(o) => {
            setOrder(o);
            setParcels(
              o ? Array.from({ length: o.boxes }, (_, i) => i + 1) : [],
            );
          }}
        />
        <Choice
          label={tr('클레임 유형')}
          value={kind}
          onChange={setKind}
          items={claimKinds}
        />
        {order && (
          <details open>
            <summary>
              {tr('대상 박스')}
              {parcels.length}
              {tr('개')}
            </summary>
            <div className="parcel-choice-grid">
              {Array.from({ length: order.boxes }, (_, i) => i + 1).map((p) => (
                <label className="check-label" key={p}>
                  <input
                    type="checkbox"
                    checked={parcels.includes(p)}
                    onChange={(e) =>
                      setParcels((s) =>
                        e.target.checked ? [...s, p] : s.filter((x) => x !== p),
                      )
                    }
                  />
                  {p}
                  {tr('번')}
                </label>
              ))}
            </div>
          </details>
        )}
        <Field label={tr('발생 상황·요청 내용')}>
          <textarea
            required
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <p>
          {tr(
            '접수 후 사진·PDF 증빙을 첨부할 수 있습니다. 기본 처리 기한은 72시간이며 관리자가 조정할 수 있습니다.',
          )}
        </p>
        <Feedback error={tr(error)} />
        <button className="btn primary" disabled={!order || !parcels.length}>
          {tr('클레임 접수')}
        </button>
      </fieldset>
    </form>
  );
}
