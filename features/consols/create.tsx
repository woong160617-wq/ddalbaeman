'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback } from '@/components/shared/controls';
import { DirectoryPicker } from '@/features/costs/shared';
import { post, message } from '@/lib/api';
export function ConsolForm({ onDone }: { onDone: (id: string) => void }) {
  const { t: tr } = useAppLocale();
  const [flight, setFlight] = useState({ id: '', name: '' }),
    [number, setNumber] = useState(''),
    [provider, setProvider] = useState(''),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  async function save() {
    setBusy(true);
    setError('');
    try {
      const r = await post<{
        id: string;
      }>('/api/consols', {
        requestId,
        flightId: flight.id,
        number,
        provider,
        note,
      });
      onDone(r.id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy} className="cost-form">
        <DirectoryPicker kind="flight" value={flight} onChange={setFlight} />
        <Field
          label={tr('콘솔 번호')}
          hint={tr('항편 내 하우스 묶음을 구분할 고유 번호입니다.')}
        >
          <input
            required
            maxLength={60}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </Field>
        <Field label={tr('콘솔사 · 담당 업체')}>
          <input
            required
            maxLength={120}
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />
        </Field>
        <Field label={tr('편성 메모')}>
          <textarea
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Feedback error={tr(error)} />
        <button className="btn primary" type="submit" disabled={!flight.id}>
          {busy ? tr('저장 중…') : tr('콘솔 생성 · 하우스 추가')}
        </button>
      </fieldset>
    </form>
  );
}
