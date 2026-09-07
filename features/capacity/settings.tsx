'use client';
import { useState } from 'react';
import type { CapacityLimit } from '@/domain/capacity/types';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
export function CapacitySettings({
  limit,
  onSaved,
}: {
  limit: CapacityLimit;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [form, setForm] = useState({
      kg: limit.grams / 1000,
      cbm: limit.volumeMm3 / 1e9,
      boxes: limit.boxes,
      warningPercent: limit.warningPercent,
      reason: '',
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post('/api/flight-capacity', {
            ...form,
            flightId: limit.flightId,
            revision: limit.revision,
            requestId: crypto.randomUUID(),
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
        <legend>{tr('항편 적재 한도 설정')}</legend>
        <p>
          {tr(
            '항공사와 확인한 한도를 입력하세요. 0은 미설정입니다. 초과 시 운영 경고를 표시하며 접수는 담당자가 판단합니다.',
          )}
        </p>
        <div className="cost-grid">
          {(
            [
              { key: 'kg', label: '중량 kg', step: '0.001', max: 1000000 },
              { key: 'cbm', label: '부피 CBM', step: '0.000001', max: 100000 },
              { key: 'boxes', label: '박스', step: '1', max: 1000000 },
              {
                key: 'warningPercent',
                label: '경고 기준 %',
                step: '1',
                max: 100,
              },
            ] as const
          ).map((f) => (
            <Field key={f.key} label={tr(f.label)}>
              <input
                required
                type="number"
                min={f.key === 'warningPercent' ? 1 : 0}
                max={f.max}
                step={f.step}
                value={form[f.key]}
                onChange={(e) =>
                  setForm({ ...form, [f.key]: Number(e.target.value) })
                }
              />
            </Field>
          ))}
          <Field label={tr('변경 사유')}>
            <input
              required
              maxLength={500}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </Field>
        </div>
        <Feedback error={tr(error)} />
        <button className="btn primary" disabled={busy}>
          {tr('한도 저장')}
        </button>
      </fieldset>
    </form>
  );
}
