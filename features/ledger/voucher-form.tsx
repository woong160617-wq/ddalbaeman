'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { billingToday } from '@/domain/billing';
import { formatMoney, type Currency } from '@/domain/money';
export interface LedgerTarget {
  id: string;
  number: string;
  partnerName: string;
  currency: Currency;
  direction: string;
  balance: number;
  targetType: string;
}
export function VoucherForm({
  period,
  onSaved,
}: {
  period: string;
  onSaved: () => void;
}) {
  const { t: tr, locale } = useAppLocale(),
    [search, setSearch] = useState(''),
    [target, setTarget] = useState(''),
    [kind, setKind] = useState('adjustment'),
    [direction, setDirection] = useState('receivable'),
    [amount, setAmount] = useState(''),
    [due, setDue] = useState(billingToday()),
    [reason, setReason] = useState(''),
    [reference, setReference] = useState(''),
    [requestId, setRequestId] = useState(() => crypto.randomUUID()),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const { data, error: loadError } = useLiveResource<{ rows: LedgerTarget[] }>(
      '/api/ledger/targets?q=' + encodeURIComponent(search),
      false,
    ),
    selected = data?.rows.find((x) => x.id === target);
  return (
    <section className="panel">
      <h2>{tr('조정·환불 전표 발행')}</h2>
      <p>
        {tr(
          '원본 명세서를 보존하고 별도 받을 금액 또는 지급할 금액을 발행합니다. 환불 전표는 환불 의무이며 실제 송금은 별도 기록합니다.',
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await post('/api/ledger', {
              requestId,
              invoiceId: target,
              kind,
              direction:
                kind === 'refund'
                  ? selected?.direction === 'receivable'
                    ? 'payable'
                    : 'receivable'
                  : direction,
              amount: Number(amount),
              period,
              dueDate: due,
              reason,
              reference,
            });
            setRequestId(crypto.randomUUID());
            setAmount('');
            setReason('');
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
            <Field label={tr('원본 명세서 번호 검색')}>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
            <Choice
              label={tr('원본 명세서')}
              value={target}
              onChange={setTarget}
              items={[
                { value: '', label: tr('선택하세요') },
                ...(data?.rows || []).map((r) => ({
                  value: r.id,
                  label: `${r.number} · ${r.partnerName} · ${r.currency}`,
                })),
              ]}
            />
            <Choice
              label={tr('전표 종류')}
              value={kind}
              onChange={setKind}
              items={[
                { value: 'adjustment', label: tr('조정 전표') },
                { value: 'refund', label: tr('환불 전표') },
              ]}
            />
            {kind === 'adjustment' && (
              <Choice
                label={tr('전표 결제 방향')}
                value={direction}
                onChange={setDirection}
                items={[
                  { value: 'receivable', label: tr('받을 금액') },
                  { value: 'payable', label: tr('지급할 금액') },
                ]}
              />
            )}
            <Field label={tr('전표 금액') + ' · ' + (selected?.currency || '')}>
              <input
                required
                type="number"
                min="0"
                step={
                  selected?.currency === 'USD' || selected?.currency === 'CNY'
                    ? '0.01'
                    : '1'
                }
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label={tr('결제 기한')}>
              <input
                required
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </Field>
            <Field label={tr('증빙 참조')}>
              <input
                required
                maxLength={200}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </Field>
            <Field label={tr('전표 사유')}>
              <textarea
                required
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </div>
          {selected && (
            <p>
              {tr('원본 미결 잔액')} ·{' '}
              {formatMoney(selected.balance, selected.currency, locale)}
            </p>
          )}
          <Feedback error={error || loadError} />
          <button className="btn btn-primary" disabled={!selected}>
            {tr('전표 확정 발행')}
          </button>
        </fieldset>
      </form>
    </section>
  );
}
