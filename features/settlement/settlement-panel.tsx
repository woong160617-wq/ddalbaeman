'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Download, Printer, Calculator, RefreshCw } from 'lucide-react';
import { Choice, Field, Feedback, Confirm } from '@/components/shared/controls';
import { Checkbox } from '@/components/ui/checkbox';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import type { Workspace, Role } from '@/domain/types';
import type { SettlementData } from '@/domain/settlement';
import { billingToday, billingModes, type BillingMode } from '@/domain/billing';
import { formatMoney, currencyOptions, type Currency } from '@/domain/money';
import { statusLabels } from '@/domain/orders';
import type { Status } from '@/domain/types';
import { post, message } from '@/lib/api';
import { TaxReview } from './tax';
import { financialAccess } from '@/domain/staff';
import { exportSettlement } from './export';
import { SettlementFlightFilter } from './flight-filter';
import { CreditDueHint } from '@/features/credit/due-hint';
export function SettlementPanel({
  workspace,
  role,
  partnerId,
  period,
  onIssued,
}: {
  workspace: Workspace;
  role: Role;
  partnerId?: string;
  period: string;
  onIssued: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [currency, setCurrency] = useState<Currency>('KRW'),
    [direction, setDirection] = useState(
      role === 'driver' ? 'payable' : 'receivable',
    ),
    [selectedPartner, setSelectedPartner] = useState(''),
    [flightId, setFlightId] = useState(''),
    [mode, setMode] = useState<BillingMode>('monthly'),
    [dueDate, setDueDate] = useState(billingToday()),
    [page, setPage] = useState(0);
  const resolvedPartner = role === 'admin' ? selectedPartner : partnerId || '';
  const params = new URLSearchParams({
    partnerId: resolvedPartner,
    direction,
    currency,
    period,
    flightId,
  });
  const selectionKey = `${params}:${mode}`;
  const [selection, setSelection] = useState<{
    key: string;
    ids: string[];
  }>({
    key: '',
    ids: [],
  });
  const selected = selection.key === selectionKey ? selection.ids : [];
  const {
    data,
    error: loadError,
    loading,
    refresh,
  } = useApiResource<SettlementData>(
    resolvedPartner ? `/api/settlements?${params}` : null,
  );
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const canIssue = workspace.member.role === 'merchant' && role === 'merchant';
  const actualPage = Math.min(
    page,
    Math.max(0, Math.ceil((data?.lines.length || 0) / 30) - 1),
  );
  function select(id: string, checked: boolean) {
    setRequestId(crypto.randomUUID());
    setSelection({
      key: selectionKey,
      ids: checked
        ? mode === 'per_order'
          ? [id]
          : [...selected.filter((x) => x !== id), id].slice(0, 100)
        : selected.filter((x) => x !== id),
    });
  }
  const total = (data?.lines || [])
    .filter((l) => selected.includes(l.orderId))
    .reduce((s, l) => s + (l.amount || 0), 0);
  return (
    <section className="settlement-panel">
      <header>
        <h2>
          <Calculator size={21} />
          {tr('정산서 직접 산출')}
        </h2>
        <p>{tr('월·항편·통화별 금액과 산출 근거를 확인하세요.')}</p>
      </header>
      <div className="flight-toolbar">
        {role === 'admin' && (
          <>
            <Field label={tr('정산 구분')}>
              <Choice
                label={tr('산출 구분')}
                value={direction}
                onChange={(v) => {
                  setDirection(v);
                  setSelectedPartner('');
                  setFlightId('');
                }}
                items={[
                  { value: 'receivable', label: tr('업주 청구') },
                  { value: 'payable', label: tr('기사 지급') },
                ]}
              />
            </Field>
            <Field label={tr('거래처')}>
              <Choice
                label={tr('산출 거래처')}
                value={selectedPartner}
                onChange={(v) => {
                  setSelectedPartner(v);
                  setFlightId('');
                }}
                items={workspace.partners
                  .filter(
                    (p) =>
                      p.kind ===
                      (direction === 'receivable' ? 'merchant' : 'driver'),
                  )
                  .map((p) => ({ value: p.id, label: p.name }))}
              />
            </Field>
          </>
        )}
        <Field label={tr('통화')}>
          <Choice
            label={tr('산출 통화')}
            value={currency}
            onChange={(v) => {
              setCurrency(v as Currency);
              setFlightId('');
            }}
            items={currencyOptions}
          />
        </Field>
        <SettlementFlightFilter value={flightId} onChange={setFlightId} />
        <button
          className="btn small"
          disabled={loading || busy}
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} />
          {tr('재산출')}
        </button>
      </div>
      <Feedback error={error || loadError} />
      {role === 'admin' &&
        workspace.member.role === 'admin' &&
        financialAccess(workspace.member) &&
        direction === 'receivable' && (
          <TaxReview
            key={period + resolvedPartner + currency}
            period={period}
            partnerId={resolvedPartner}
            currency={currency}
          />
        )}
      {!resolvedPartner && (
        <p className="help-text">{tr('정산할 거래처를 선택하세요.')}</p>
      )}
      {data && (
        <>
          <div className="statement-totals">
            <div>
              <span>{tr('전체 산출액')}</span>
              <strong>{formatMoney(data.total, currency, locale)}</strong>
            </div>
            <div>
              <span>{tr('입고 완료분')}</span>
              <strong>
                {formatMoney(data.completedTotal, currency, locale)}
              </strong>
            </div>
          </div>
          {data.unpriced > 0 && (
            <p className="help-text">
              {tr('기사 지급액 미확정')}
              {data.unpriced}
              {tr('건은 합계에서 제외했습니다.')}
            </p>
          )}
          <p className="help-text">
            {tr(
              '미입고 건은 예상액입니다. 정산월은 입고 마감일의 한국시간 기준이며, 통화 간 환산은 하지 않습니다.',
            )}
          </p>
          <div className="button-row">
            <button
              className="btn"
              disabled={!data.lines.length}
              onClick={() => exportSettlement(data)}
            >
              <Download size={17} />
              {tr('정산서 CSV')}
            </button>
            <a
              className="btn"
              target="_blank"
              rel="noreferrer"
              href={`/settlement/print?${params}`}
            >
              <Printer size={17} />
              {tr('정산서 인쇄 / PDF')}
            </a>
          </div>
          {canIssue && (
            <div className="self-issue-controls">
              <h3>{tr('입고 완료 항편 오더 청구서 발행')}</h3>
              <CreditDueHint
                merchantId={resolvedPartner}
                currency={currency}
                onApply={(v) => {
                  setDueDate(v);
                  setRequestId(crypto.randomUUID());
                }}
              />
              <div className="form-grid">
                <Field label={tr('결제 방식')}>
                  <Choice
                    label={tr('직접 발행 방식')}
                    value={mode}
                    onChange={(v) => setMode(v as BillingMode)}
                    items={billingModes}
                  />
                </Field>
                <Field label={tr('결제 기한 (업무 날짜)')}>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      setRequestId(crypto.randomUUID());
                    }}
                  />
                </Field>
              </div>
              <p>
                {tr(
                  '입고 완료·미발행 건만 선택할 수 있습니다. 월별은 최대 100건을 합산합니다.',
                )}
              </p>
              <button
                className="text-button"
                disabled={busy || !data.eligibleIds.length}
                onClick={() => {
                  setSelection({
                    key: selectionKey,
                    ids:
                      mode === 'per_order'
                        ? data.eligibleIds.slice(0, 1)
                        : data.eligibleIds.slice(0, 100),
                  });
                  setRequestId(crypto.randomUUID());
                }}
              >
                {tr('발행 가능 건')}
                {mode === 'monthly' ? tr('최대 100건') : tr('1건')}
                {tr('선택')}
              </button>
            </div>
          )}
          <div className="settlement-lines">
            {data.lines
              .slice(actualPage * 30, (actualPage + 1) * 30)
              .map((l) => (
                <div key={l.orderId} className="settlement-line">
                  {canIssue && (
                    <Checkbox
                      aria-label={tr('{0} 청구 선택', { '0': l.reference })}
                      checked={selected.includes(l.orderId)}
                      disabled={
                        busy ||
                        !data.eligibleIds.includes(l.orderId) ||
                        (!selected.includes(l.orderId) &&
                          mode === 'monthly' &&
                          selected.length >= 100)
                      }
                      onCheckedChange={(v) => select(l.orderId, v === true)}
                    />
                  )}
                  <div>
                    <strong>{l.reference}</strong>
                    {l.pendingMeasurement && (
                      <small>{tr('실측 승인 대기')}</small>
                    )}
                    {!!l.adjustments?.length && (
                      <small>
                        {tr('별도 실측 차액')}
                        {formatMoney(l.adjustmentAmount || 0, currency, locale)}
                        {tr('포함')}
                      </small>
                    )}
                    <small>
                      {l.flightCode || tr('일반 오더')} ·{' '}
                      {tr(statusLabels[l.status as Status])} ·{' '}
                      {l.invoiceId ? tr('명세서 발행됨') : tr('미발행')}
                    </small>
                    {l.calculation && (
                      <small>
                        {formatMoney(l.calculation.unitPrice, currency, locale)}{' '}
                        × {l.calculation.quantity}
                        {l.calculation.unit === 'box'
                          ? tr('박스')
                          : l.calculation.unit === 'order'
                            ? tr('건')
                            : 'kg'}
                      </small>
                    )}
                  </div>
                  <b>
                    {l.amount === null
                      ? tr('미확정')
                      : formatMoney(l.amount, currency, locale)}
                  </b>
                </div>
              ))}
          </div>
          {!data.lines.length && (
            <p className="help-text">
              {tr('해당 월·항편·통화의 오더가 없습니다.')}
            </p>
          )}
          <div className="flight-pagination">
            <span>
              {data.lines.length}
              {tr('건')}
            </span>
            <button
              className="btn small"
              disabled={actualPage === 0}
              onClick={() => setPage(actualPage - 1)}
            >
              {tr('이전')}
            </button>
            <span>{actualPage + 1}</span>
            <button
              className="btn small"
              disabled={(actualPage + 1) * 30 >= data.lines.length}
              onClick={() => setPage(actualPage + 1)}
            >
              {tr('다음')}
            </button>
          </div>
          {canIssue && (
            <button
              className="btn primary self-issue-button"
              disabled={busy || !selected.length || !dueDate}
              onClick={() => setConfirm(true)}
            >
              {selected.length}
              {tr('건 ·')}
              {formatMoney(total, currency, locale)}
              {tr('청구서 발행')}
            </button>
          )}
        </>
      )}
      {loading && <output>{tr('정산 금액을 산출하는 중…')}</output>}
      <Confirm
        open={confirm}
        title={tr('선택한 오더의 청구서를 발행할까요?')}
        description={tr(
          '{0}건 · {1}. 저장된 항편 단가로 발행되며 결제 기한은 {2}입니다. 실제 결제는 발생하지 않습니다.',
          {
            '0': selected.length,
            '1': formatMoney(total, currency, locale),
            '2': dueDate,
          },
        )}
        busy={busy}
        onClose={() => setConfirm(false)}
        onConfirm={async () => {
          setBusy(true);
          setError('');
          try {
            const result = await post<{
              id: string;
            }>('/api/settlements', {
              requestId,
              currency,
              period,
              mode,
              dueDate,
              orderIds: selected,
            });
            setConfirm(false);
            setSelection({ key: '', ids: [] });
            setRequestId(crypto.randomUUID());
            void refresh();
            onIssued(result.id);
          } catch (e) {
            setError(message(e));
            setConfirm(false);
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}
