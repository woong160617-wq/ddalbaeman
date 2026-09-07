'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Choice, Field, Feedback, Empty } from '@/components/shared/controls';
import {
  billingModes,
  billingToday,
  directions,
  type BillingMode,
  type Direction,
} from '@/domain/billing';
import {
  currencies,
  currencyOptions,
  formatMoney,
  majorAmount,
  type Currency,
} from '@/domain/money';
import type { Order, Partner } from '@/domain/types';
import { api, post, message } from '@/lib/api';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { RetryRead } from '@/components/shared/retry-read';
import { CreditDueHint } from '@/features/credit/due-hint';
type Candidate = Pick<
  Order,
  'id' | 'reference' | 'fee' | 'currency' | 'deadline' | 'status'
> & {
  flightId?: string;
  flightCode?: string;
};
export function InvoiceForm({
  partners,
  period: initialPeriod,
  onClose,
  onCreated,
}: {
  partners: Partner[];
  period: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [kind, setKind] = useState<Direction>('receivable'),
    [partnerId, setPartnerId] = useState('');
  const [currency, setCurrency] = useState<Currency>('KRW'),
    [mode, setMode] = useState<BillingMode>('per_order');
  const [period, setPeriod] = useState(initialPeriod),
    [dueDate, setDueDate] = useState(billingToday()),
    [memo, setMemo] = useState('');
  const [selection, setSelection] = useState<{
    key: string;
    values: Record<string, string>;
  }>({ key: '', values: {} });
  const [query, setQuery] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const params = new URLSearchParams({
    partnerId,
    currency,
    direction: kind,
    period,
    q: query,
  });
  const selectionKey = `${params}:${mode}`;
  const selected = selection.key === selectionKey ? selection.values : {};
  function setSelected(next: React.SetStateAction<Record<string, string>>) {
    setSelection((prev) => ({
      key: selectionKey,
      values:
        typeof next === 'function'
          ? next(prev.key === selectionKey ? prev.values : {})
          : next,
    }));
  }
  const {
    data: candidates,
    error: loadError,
    loading,
    refresh,
  } = useBillingResource<{
    orders: Candidate[];
    hasMore: boolean;
  }>(partnerId ? `/api/billing/candidates?${params}` : null);
  const orders = candidates?.orders || [],
    hasMore = candidates?.hasMore || false;
  useEffect(() => {
    if (!partnerId) return;
    let live = true;
    api<{
      preference: BillingMode;
    }>(
      `/api/billing?${new URLSearchParams({ partnerId, period: initialPeriod })}`,
    )
      .then((r) => {
        if (live) setMode(r.preference);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [partnerId, initialPeriod]);
  const count = Object.keys(selected).length;
  const total =
    Object.values(selected).reduce((sum, v) => sum + (Number(v) || 0), 0) *
    10 ** currencies[currency].digits;
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="billing-dialog" style={{ maxWidth: 800 }}>
        <DialogTitle>{tr('청구·지급 명세서 발행')}</DialogTitle>
        <DialogDescription>
          {tr(
            '거래처와 통화가 같은 오더를 묶습니다. 금액을 확인한 후 발행하세요.',
          )}
        </DialogDescription>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || loading || loadError || !candidates || !count) return;
            setBusy(true);
            setError('');
            try {
              const r = await post<{
                id: string;
              }>('/api/billing', {
                requestId,
                partnerId,
                direction: kind,
                currency,
                mode,
                period,
                dueDate,
                memo,
                lines: Object.entries(selected).map(([orderId, amount]) => ({
                  orderId,
                  amount: Number(amount),
                })),
              });
              onCreated(r.id);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} className="billing-fieldset">
            <div className="form-grid">
              <Field label={tr('정산 방향')}>
                <Choice
                  label={tr('정산 방향')}
                  value={kind}
                  onChange={(v) => {
                    setKind(v as Direction);
                    setPartnerId('');
                  }}
                  items={directions}
                />
              </Field>
              <Field
                label={
                  kind === 'receivable' ? tr('출고 업체') : tr('지급받을 기사')
                }
              >
                <Choice
                  label={tr('정산 거래처')}
                  value={partnerId}
                  onChange={setPartnerId}
                  items={partners
                    .filter(
                      (p) =>
                        p.active &&
                        p.kind ===
                          (kind === 'receivable' ? 'merchant' : 'driver'),
                    )
                    .map((p) => ({ value: p.id, label: p.name }))}
                />
              </Field>
              <Field label={tr('통화')}>
                <Choice
                  label={tr('정산 통화')}
                  value={currency}
                  onChange={(v) => setCurrency(v as Currency)}
                  items={currencyOptions}
                />
              </Field>
              <Field label={tr('결제 방식')}>
                <Choice
                  label={tr('결제 방식')}
                  value={mode}
                  onChange={(v) => {
                    setMode(v as BillingMode);
                    setSelected({});
                  }}
                  items={billingModes}
                />
              </Field>
              <Field label={tr('정산월 / 입고 마감월 (한국시간)')}>
                <input
                  type="month"
                  required
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                />
              </Field>
              <Field label={tr('결제 기한 (한국 날짜)')}>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </Field>
            </div>
            {kind === 'receivable' && partnerId && (
              <CreditDueHint
                merchantId={partnerId}
                currency={currency}
                onApply={setDueDate}
              />
            )}
            <Field label={tr('오더 번호 검색')}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value.toUpperCase())}
                placeholder="DB-…"
              />
            </Field>
            <p className="billing-hint">
              {kind === 'receivable'
                ? tr('업주 운송비를 기본 금액으로 불러옵니다.')
                : tr('기사와 합의한 지급액을 직접 입력하세요.')}{' '}
              {mode === 'monthly'
                ? tr('최대 100건을 한 명세서로 합산합니다.')
                : tr('오더 한 건씩 발행합니다.')}
            </p>
            {loading ? (
              <output>{tr('대상 오더를 불러오는 중…')}</output>
            ) : loadError ? (
              <output>{tr('대상 오더를 불러오지 못했습니다.')}</output>
            ) : orders.length ? (
              <div className="billing-candidates">
                {orders.map((o) => (
                  <div className="billing-candidate" key={o.id}>
                    <label>
                      <Checkbox
                        checked={o.id in selected}
                        onCheckedChange={(checked) =>
                          setSelected((prev) => {
                            if (!checked) {
                              const next = { ...prev };
                              delete next[o.id];
                              return next;
                            }
                            return {
                              ...(mode === 'monthly' ? prev : {}),
                              [o.id]:
                                kind === 'receivable' || o.flightId
                                  ? String(majorAmount(o.fee, currency))
                                  : '',
                            };
                          })
                        }
                      />
                      <span>
                        {o.reference}
                        <small>
                          {tr('입고 마감')}{' '}
                          {new Intl.DateTimeFormat('ko-KR', {
                            timeZone: 'Asia/Seoul',
                            month: '2-digit',
                            day: '2-digit',
                          }).format(new Date(o.deadline))}
                        </small>
                      </span>
                    </label>
                    {o.id in selected && (
                      <Field label={tr('금액 ({0})', { '0': currency })}>
                        <input
                          aria-label={tr('{0} 금액', { '0': o.reference })}
                          type="number"
                          min={1 / 10 ** currencies[currency].digits}
                          max={1e12 / 10 ** currencies[currency].digits}
                          step={1 / 10 ** currencies[currency].digits}
                          required
                          value={selected[o.id]}
                          readOnly={!!o.flightId}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [o.id]: e.target.value,
                            }))
                          }
                        />
                      </Field>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title={
                  partnerId
                    ? tr('미청구 오더가 없습니다.')
                    : tr('거래처를 선택하세요.')
                }
                description={tr(
                  '선택한 입고 마감월·통화의 오더를 표시합니다. 이미 발행한 오더와 취소 오더는 제외됩니다.',
                )}
              />
            )}
            {hasMore && (
              <p className="billing-hint">
                {tr(
                  '100건까지 표시 중입니다. 오더 번호로 검색하거나 현재 건을 발행한 뒤 나머지를 이어서 처리하세요.',
                )}
              </p>
            )}
            <Field label={tr('명세서 메모')}>
              <textarea
                maxLength={1000}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                rows={2}
              />
            </Field>
            <div className="billing-total">
              <span>
                {count}
                {tr('건 합계')}
              </span>
              <strong>
                {formatMoney(Math.round(total), currency, locale)}
              </strong>
            </div>
            <Feedback error={error || loadError} />
            <RetryRead
              error={loadError}
              loading={loading || busy}
              retry={refresh}
            />
            <div className="dialog-actions">
              <button type="button" className="btn secondary" onClick={onClose}>
                {tr('닫기')}
              </button>
              <button
                className="btn"
                disabled={!count || loading || !!loadError || !candidates}
              >
                {busy ? tr('발행 중…') : tr('명세서 발행')}
              </button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
