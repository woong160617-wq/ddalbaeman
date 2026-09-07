'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { billingToday } from '@/domain/billing';
import {
  currencyOptions,
  currencies,
  formatMoney,
  type Currency,
} from '@/domain/money';
import { costCategories, type CostPreview } from '@/domain/costs/types';
import { post, message } from '@/lib/api';
import { AllocationEditor, defaultAllocation } from './allocation';
import { AllocationTable, DirectoryPicker } from './shared';
export function CostForm({ onDone }: { onDone: (id: string) => void }) {
  const { t: tr, locale } = useAppLocale();
  const [supplier, setSupplier] = useState({ id: '', name: '' }),
    [flight, setFlight] = useState({ id: '', name: '' }),
    [selection, setSelection] = useState(defaultAllocation);
  const [form, setForm] = useState({
    category: 'air',
    currency: 'CNY' as Currency,
    amount: '',
    documentNo: '',
    lineNumber: '1',
    period: billingToday().slice(0, 7),
    dueDate: billingToday(),
    note: '',
  });
  const [requestId] = useState(() => crypto.randomUUID()),
    [preview, setPreview] = useState<CostPreview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  function edit<T extends keyof typeof form>(key: T, value: (typeof form)[T]) {
    setForm({ ...form, [key]: value });
    setPreview(null);
  }
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const payload = {
        ...form,
        ...selection,
        supplierId: supplier.id,
        flightId: flight.id,
        amount: Number(form.amount),
        lineNumber: Number(form.lineNumber),
        requestId,
      };
      if (preview) {
        const result = await post<{
          id: string;
        }>('/api/costs', {
          ...payload,
          action: 'create',
          previewToken: preview.token,
        });
        onDone(result.id);
      } else
        setPreview(
          await post<CostPreview>('/api/costs', {
            ...payload,
            action: 'preview',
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
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={busy} className="cost-form">
        <div className="cost-grid">
          <DirectoryPicker
            kind="supplier"
            value={supplier}
            onChange={(v) => {
              setSupplier(v);
              setPreview(null);
            }}
          />
          <DirectoryPicker
            kind="flight"
            value={flight}
            onChange={(v) => {
              setFlight(v);
              setSelection(defaultAllocation);
              setPreview(null);
            }}
          />
        </div>
        <div className="cost-grid">
          <Choice
            label={tr('원가 항목')}
            value={form.category}
            items={costCategories}
            onChange={(v) => edit('category', v)}
          />
          <Choice
            label={tr('원가 통화')}
            value={form.currency}
            items={currencyOptions}
            onChange={(v) => edit('currency', v as Currency)}
          />
          <Field label={tr('공급처 청구 금액')}>
            <input
              required
              type="number"
              min={currencies[form.currency].digits ? 0.01 : 1}
              step={currencies[form.currency].digits ? 0.01 : 1}
              value={form.amount}
              onChange={(e) => edit('amount', e.target.value)}
            />
          </Field>
          <Field label={tr('공급처 청구서 번호')}>
            <input
              required
              maxLength={120}
              value={form.documentNo}
              onChange={(e) => edit('documentNo', e.target.value)}
            />
          </Field>
          <Field
            label={tr('청구서 항목 번호')}
            hint={tr('한 청구서의 여러 비용은 항목 번호를 달리 입력하세요.')}
          >
            <input
              required
              type="number"
              min="1"
              max="9999"
              step="1"
              value={form.lineNumber}
              onChange={(e) => edit('lineNumber', e.target.value)}
            />
          </Field>
          <Field label={tr('원가 귀속월')}>
            <input
              required
              type="month"
              value={form.period}
              onChange={(e) => edit('period', e.target.value)}
            />
          </Field>
          <Field label={tr('지급 기한')}>
            <input
              required
              type="date"
              value={form.dueDate}
              onChange={(e) => edit('dueDate', e.target.value)}
            />
          </Field>
        </div>
        <Field label={tr('원가 메모')}>
          <textarea
            maxLength={1000}
            value={form.note}
            onChange={(e) => edit('note', e.target.value)}
          />
        </Field>
        <AllocationEditor
          key={flight.id}
          flightId={flight.id}
          value={selection}
          onChange={(v) => {
            setSelection(v);
            setPreview(null);
          }}
        />
        {preview && (
          <section className="cost-preview">
            <h3>
              {tr('배부 확인 ·')}
              {preview.flightCode}
            </h3>
            <p>
              {preview.supplierName} ·{' '}
              {formatMoney(
                preview.input.amount,
                preview.input.currency,
                locale,
              )}{' '}
              · {preview.targetCount}
              {tr('건')}
            </p>
            <AllocationTable
              rows={preview.allocations}
              currency={preview.input.currency}
              method={preview.input.method}
            />
            <p>
              {tr(
                '확정하면 해당 귀속월의 매입과 공급처 미지급금에 반영됩니다.',
              )}
            </p>
          </section>
        )}
        <Feedback error={tr(error)} />
        <div className="billing-toolbar">
          {preview && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setPreview(null)}
            >
              {tr('배부 다시 계산')}
            </button>
          )}
          <button
            type="submit"
            className="btn primary"
            disabled={!supplier.id || !flight.id}
          >
            {busy
              ? tr('처리 중…')
              : preview
                ? tr('확인한 원가 확정 등록')
                : tr('배부 미리보기')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
