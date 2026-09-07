'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { currencyOptions } from '@/domain/money';
import { post, message } from '@/lib/api';
export function FxForm({
  period,
  onSaved,
}: {
  period: string;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [from, setFrom] = useState('USD'),
    [to, setTo] = useState('KRW'),
    [rate, setRate] = useState(''),
    [day, setDay] = useState(period + '-01'),
    [source, setSource] = useState(''),
    [reason, setReason] = useState(''),
    [requestId, setRequestId] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <section className="panel">
      <h3>{tr('보고 환율 확정')}</h3>
      <p>
        {tr(
          '원통화 1단위당 보고통화 금액을 입력하세요. 출처·기준일과 함께 확정 보존하며 자동 시세가 아닙니다.',
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await post('/api/ledger/fx', {
              requestId,
              period,
              fromCurrency: from,
              toCurrency: to,
              rate,
              rateDate: day,
              source,
              reason,
            });
            setRequestId(crypto.randomUUID());
            setRate('');
            onSaved();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <Choice
              label={tr('원통화')}
              value={from}
              onChange={setFrom}
              items={currencyOptions}
            />
            <Choice
              label={tr('보고통화')}
              value={to}
              onChange={setTo}
              items={currencyOptions}
            />
            <Field label={tr('환율 (소수 8자리)')}>
              <input
                required
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
              />
            </Field>
            <Field label={tr('환율 기준일')}>
              <input
                required
                type="date"
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </Field>
            <Field label={tr('환율 출처')}>
              <input
                required
                maxLength={500}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder={tr('은행 고시표·계약 문서 등')}
              />
            </Field>
            <Field label={tr('환산 근거')}>
              <input
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </div>
          <Feedback error={error} />
          <button className="btn">{tr('해당 월 환율 확정')}</button>
        </fieldset>
      </form>
    </section>
  );
}
