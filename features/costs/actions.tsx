'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback, Confirm } from '@/components/shared/controls';
import { post, patch, message } from '@/lib/api';
import { majorAmount, currencies, formatMoney } from '@/domain/money';
import type { CostEntry, CostPreview } from '@/domain/costs/types';
import { AllocationEditor, defaultAllocation } from './allocation';
import { AllocationTable } from './shared';
export function CostPayment({
  cost,
  onDone,
}: {
  cost: CostEntry;
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [amount, setAmount] = useState(
      String(majorAmount(cost.amount - cost.paid, cost.currency)),
    ),
    [reference, setReference] = useState(''),
    [memo, setMemo] = useState(''),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  async function save() {
    setBusy(true);
    setError('');
    try {
      await post('/api/costs/' + cost.id + '/payments', {
        requestId,
        revision: cost.revision,
        amount: Number(amount),
        reference,
        memo,
      });
      onDone();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <form
      className="cost-section"
      onSubmit={(e) => {
        e.preventDefault();
        setConfirm(true);
      }}
    >
      <h3>{tr('공급처 지급 확인')}</h3>
      <p>
        {tr(
          '이미 송금한 금액과 거래번호를 기록합니다. 여기서 실제 송금은 실행되지 않습니다.',
        )}
      </p>
      <fieldset disabled={busy} className="cost-form">
        <div className="cost-grid">
          <Field label={tr('지급 확인 금액 · ') + cost.currency}>
            <input
              required
              type="number"
              min={currencies[cost.currency].digits ? 0.01 : 1}
              step={currencies[cost.currency].digits ? 0.01 : 1}
              max={majorAmount(cost.amount - cost.paid, cost.currency)}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={tr('지급 거래번호')}>
            <input
              required
              maxLength={180}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
        </div>
        <Field label={tr('지급 확인 메모')}>
          <input
            required
            maxLength={500}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
        </Field>
        <Feedback error={tr(error)} />
        <button className="btn primary" type="submit">
          {tr('지급 기록 확인')}
        </button>
      </fieldset>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title={tr('공급처 지급 확인')}
        description={
          cost.supplierName +
          tr('에 ') +
          amount +
          ' ' +
          cost.currency +
          tr(
            ' 지급한 기록을 확정합니다. 잔액에서 차감되며 확정 기록은 취소할 수 없습니다.',
          )
        }
        busy={busy}
        onConfirm={() => void save()}
      />
    </form>
  );
}
export function CostReallocation({
  cost,
  onDone,
}: {
  cost: CostEntry;
  onDone: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [selection, setSelection] = useState(defaultAllocation),
    [reason, setReason] = useState(''),
    [preview, setPreview] = useState<CostPreview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  async function save() {
    setBusy(true);
    setError('');
    try {
      const payload = {
        ...selection,
        reason,
        revision: cost.revision,
        requestId,
      };
      if (preview) {
        await patch('/api/costs/' + cost.id, {
          ...payload,
          action: 'allocate',
          previewToken: preview.token,
        });
        onDone();
      } else
        setPreview(
          await patch<CostPreview>('/api/costs/' + cost.id, {
            ...payload,
            action: 'previewAllocation',
          }),
        );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="cost-section"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h3>{tr('배부 변경')}</h3>
      <p>
        {tr('원가')}
        {formatMoney(cost.amount, cost.currency, locale)}
        {tr(
          '와 지급 기록은 그대로 유지하고 배부 대상·비율을 변경합니다. 이전 배부 이력도 보관됩니다.',
        )}
      </p>
      <fieldset disabled={busy} className="cost-form">
        <AllocationEditor
          flightId={cost.flightId}
          value={selection}
          onChange={(v) => {
            setSelection(v);
            setPreview(null);
          }}
        />
        <Field label={tr('배부 변경 사유')}>
          <input
            required
            maxLength={1000}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setPreview(null);
            }}
          />
        </Field>
        {preview && (
          <AllocationTable
            rows={preview.allocations}
            currency={cost.currency}
            method={selection.method}
          />
        )}
        <Feedback error={tr(error)} />
        <div className="billing-toolbar">
          {preview && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setPreview(null)}
            >
              {tr('다시 계산')}
            </button>
          )}
          <button type="submit" className="btn primary">
            {busy
              ? tr('처리 중…')
              : preview
                ? tr('배부 변경 확정')
                : tr('새 배부 미리보기')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
export function CostVoid({
  cost,
  onDone,
}: {
  cost: CostEntry;
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [reason, setReason] = useState(''),
    [confirm, setConfirm] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError('');
    try {
      await patch('/api/costs/' + cost.id, {
        action: 'void',
        revision: cost.revision,
        reason,
      });
      onDone();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <form
      className="cost-section"
      onSubmit={(e) => {
        e.preventDefault();
        setConfirm(true);
      }}
    >
      <h3>{tr('잘못 등록한 원가 취소')}</h3>
      <Field label={tr('취소 사유')}>
        <input
          required
          disabled={busy}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Feedback error={tr(error)} />
      <button className="btn secondary" disabled={busy} type="submit">
        {tr('원가 취소')}
      </button>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title={tr('원가를 취소할까요?')}
        description={tr(
          '해당 원가를 매입·손익·미지급금 집계에서 제외하고 취소 이력을 보관합니다.',
        )}
        busy={busy}
        onConfirm={() => void save()}
      />
    </form>
  );
}
