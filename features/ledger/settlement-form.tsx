'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { billingToday } from '@/domain/billing';
import type { Voucher } from '@/domain/ledger';
import { formatMoney } from '@/domain/money';
import type { LedgerTarget } from './voucher-form';
export function VoucherSettlementForm({
  voucher: v,
  onSaved,
}: {
  voucher: Voucher;
  onSaved: () => void;
}) {
  const { t: tr, locale } = useAppLocale(),
    [kind, setKind] = useState('cash'),
    [target, setTarget] = useState(''),
    [search, setSearch] = useState(''),
    [amount, setAmount] = useState(''),
    [date, setDate] = useState(billingToday()),
    [reference, setReference] = useState(''),
    [reason, setReason] = useState(''),
    [requestId, setRequestId] = useState(() => crypto.randomUUID()),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    { data, error: loadError } = useLiveResource<{ rows: LedgerTarget[] }>(
      kind === 'offset'
        ? '/api/ledger/targets?' +
            new URLSearchParams({ voucherId: v.id, q: search })
        : null,
      false,
    ),
    selected = data?.rows.find((x) => x.id === target);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
          await post('/api/ledger/' + v.id, {
            requestId,
            kind,
            amount: Number(amount),
            businessDate: date,
            reference,
            reason,
            revision: v.revision,
            targetId: target,
            targetType: selected?.targetType,
          });
          setRequestId(crypto.randomUUID());
          setAmount('');
          onSaved();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <h3>{tr('전표 입출금·상계 기록')}</h3>
        <p>
          {tr(
            '실제 확인한 거래만 기록하세요. 이 화면은 송금을 실행하지 않습니다.',
          )}
        </p>
        <div className="form-grid">
          <Choice
            label={tr('처리 방식')}
            value={kind}
            onChange={setKind}
            items={[
              { value: 'cash', label: tr('실제 입출금 기록') },
              { value: 'offset', label: tr('반대 방향 채권·채무 상계') },
            ]}
          />
          {kind === 'offset' && (
            <>
              <Field label={tr('상계 대상 번호 검색')}>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </Field>
              <Choice
                label={tr('상계 대상')}
                value={target}
                onChange={setTarget}
                items={[
                  { value: '', label: tr('선택하세요') },
                  ...(data?.rows || []).map((r) => ({
                    value: r.id,
                    label: `${r.number} · ${formatMoney(r.balance, r.currency, locale)}`,
                  })),
                ]}
              />
            </>
          )}
          <Field label={tr('처리 금액') + ' · ' + v.currency}>
            <input
              required
              type="number"
              min="0"
              step={['USD', 'CNY'].includes(v.currency) ? '0.01' : '1'}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={tr('실제 업무 날짜 (한국 회계 기준)')}>
            <input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label={tr('거래·상계 참조')}>
            <input
              required
              maxLength={200}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <Field label={tr('처리 사유')}>
            <textarea
              required
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
        <Feedback error={error || loadError} />
        <button
          className="btn btn-primary"
          disabled={kind === 'offset' && !selected}
        >
          {tr('입출금·상계 확정')}
        </button>
      </fieldset>
    </form>
  );
}
