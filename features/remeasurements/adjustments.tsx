'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback } from '@/components/shared/controls';
import type {
  MeasurementDetail,
  WeightAdjustment,
} from '@/domain/remeasurements/types';
import { formatMoney, majorAmount } from '@/domain/money';
import { formatTime } from '@/domain/orders';
import { post, message } from '@/lib/api';
function AdjustmentPayment({
  adjustment: a,
  onSaved,
}: {
  adjustment: WeightAdjustment;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [amount, setAmount] = useState(
      String(majorAmount(Math.abs(a.amount) - a.settled, a.currency)),
    ),
    [reference, setReference] = useState(''),
    [memo, setMemo] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  return (
    <form
      className="measurement-payment"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post(`/api/orders/${a.orderId}/remeasurements/payments`, {
            requestId,
            adjustmentId: a.id,
            revision: a.lastMutation,
            amount: Number(amount),
            reference,
            memo,
          });
          onSaved();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        {tr('실제')}
        {a.amount > 0 ? tr('추가 입금') : tr('환급 송금')}
        {tr('을 확인한 뒤 기록하세요. 부분 금액도 가능합니다.')}
      </p>
      <fieldset
        disabled={busy}
        onChange={() => setRequestId(crypto.randomUUID())}
      >
        <Field label={tr('확인 금액')}>
          <input
            value={amount}
            required
            inputMode="decimal"
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label={tr('거래번호')}>
          <input
            value={reference}
            required
            maxLength={180}
            onChange={(e) => setReference(e.target.value)}
          />
        </Field>
        <Field label={tr('확인 메모')}>
          <input
            value={memo}
            required
            maxLength={500}
            onChange={(e) => setMemo(e.target.value)}
          />
        </Field>
        <button className="btn secondary" type="submit">
          {a.amount > 0 ? tr('입금') : tr('환급')}
          {tr('확인 기록')}
        </button>
      </fieldset>
      <Feedback error={tr(error)} />
    </form>
  );
}
export function AdjustmentList({
  data,
  admin = false,
  onSaved = () => {},
}: {
  data: MeasurementDetail;
  admin?: boolean;
  onSaved?: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  if (!data.adjustments.length) return null;
  return (
    <section className="measurement-adjustments">
      <h3>{tr('기발행 명세서 차액 전표')}</h3>
      <p>
        {tr(
          '원본 명세서와 별도로 결제합니다. 감액은 환급으로 기록하며 원본 청구 잔액과 자동 상계하지 않습니다.',
        )}
      </p>
      {data.adjustments.map((a) => (
        <article className="measurement-card" key={a.id}>
          <strong>
            {a.amount > 0 ? tr('추가 청구') : tr('환급')}{' '}
            {formatMoney(Math.abs(a.amount), a.currency, locale)}
          </strong>
          <p>
            {tr('정산월')}
            {a.period}
            {tr('· 확인')}
            {formatMoney(a.settled, a.currency, locale)}
            {tr('· 잔액')}{' '}
            {formatMoney(Math.abs(a.amount) - a.settled, a.currency, locale)}
          </p>
          <a
            className="text-button"
            href={`/billing/${a.invoiceId}/print`}
            target="_blank"
            rel="noreferrer"
          >
            {tr('원본 명세서')}
          </a>
          <p className="measurement-basis">
            {tr('전표 번호')}
            {a.id}
          </p>
          {data.payments
            .filter((p) => p.adjustmentId === a.id)
            .map((p) => (
              <p key={p.id}>
                {formatMoney(p.amount, a.currency, locale)} · {p.reference} ·{' '}
                {p.createdName} · {formatTime(p.createdAt, undefined, locale)}
                <br />
                {p.memo}
              </p>
            ))}
          {admin && a.settled < Math.abs(a.amount) && (
            <AdjustmentPayment
              key={a.lastMutation}
              adjustment={a}
              onSaved={onSaved}
            />
          )}
        </article>
      ))}
    </section>
  );
}
