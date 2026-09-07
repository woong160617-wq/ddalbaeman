'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import type { Invoice } from '@/domain/billing';
import { currencies, formatMoney, majorAmount } from '@/domain/money';
import { post, message } from '@/lib/api';
export function PaymentForm({
  invoice,
  isAdmin,
  onSaved,
}: {
  invoice: Invoice;
  isAdmin: boolean;
  onSaved: () => Promise<void>;
}) {
  const { t: tr, locale } = useAppLocale();
  const [amount, setAmount] = useState(''),
    [reference, setReference] = useState(''),
    [method, setMethod] = useState('bank'),
    [memo, setMemo] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const action = isAdmin
    ? invoice.direction === 'payable'
      ? tr('지급 기록')
      : tr('입금 확인')
    : tr('입금 확인 요청');
  return (
    <form
      className="billing-payment-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post(`/api/billing/${invoice.id}/payments`, {
            requestId,
            amount: Number(amount),
            method,
            reference,
            memo,
          });
          setAmount('');
          setReference('');
          setMemo('');
          setRequestId(crypto.randomUUID());
          await onSaved();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{action}</h3>
      <p className="billing-hint">
        {isAdmin
          ? tr('실제 계좌의 입금·지급을 확인한 금액만 기록하세요.')
          : tr(
              '이체 후 입금자명과 참조 번호를 남겨 주세요. 관리자가 확인하면 잔액에 반영됩니다.',
            )}{' '}
        {tr('이 화면에서 돈이 이체되지는 않습니다.')}
      </p>
      <fieldset disabled={busy} className="billing-fieldset">
        <div className="form-grid">
          <Field
            label={tr('금액 ({0})', { '0': invoice.currency })}
            hint={tr('잔액 {0}', {
              '0': formatMoney(
                invoice.total - invoice.paid,
                invoice.currency,
                locale,
              ),
            })}
          >
            <input
              type="number"
              required
              min={1 / 10 ** currencies[invoice.currency].digits}
              max={Math.min(
                majorAmount(invoice.total - invoice.paid, invoice.currency),
                1e12 / 10 ** currencies[invoice.currency].digits,
              )}
              step={1 / 10 ** currencies[invoice.currency].digits}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={tr('결제 수단')}>
            <Choice
              label={tr('결제 수단')}
              value={method}
              onChange={setMethod}
              items={[
                { value: 'bank', label: tr('계좌이체') },
                { value: 'cash', label: tr('현금') },
                { value: 'other', label: tr('기타') },
              ]}
            />
          </Field>
          <Field label={tr('입금자·이체 참조')}>
            <input
              required
              maxLength={200}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <Field label={tr('메모')}>
            <input
              maxLength={500}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </Field>
        </div>
        <Feedback error={tr(error)} />
        <button className="btn" disabled={busy}>
          {busy ? tr('처리 중…') : action}
        </button>
      </fieldset>
    </form>
  );
}
