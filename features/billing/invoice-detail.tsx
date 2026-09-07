'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { InvoiceAdjustmentLinks } from '@/features/remeasurements/invoice-links';
import { InvoiceLedgerLinks } from '@/features/ledger/invoice-links';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Field, Feedback, Confirm } from '@/components/shared/controls';
import { invoiceStatus, type InvoiceDetail as Detail } from '@/domain/billing';
import { formatMoney, majorAmount } from '@/domain/money';
import { formatTime, csvCell } from '@/domain/orders';
import { patch, message } from '@/lib/api';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { RetryRead } from '@/components/shared/retry-read';
import { PaymentForm } from './payment-form';
function exportDetail(data: Detail) {
  const rows = [
    ['명세서', '거래처', '정산월', '방향', '통화', '오더', '금액'],
    ...data.lines.map((l) => [
      data.invoice.number,
      data.invoice.partnerName,
      data.invoice.period,
      data.invoice.direction,
      data.invoice.currency,
      l.reference,
      majorAmount(l.amount, data.invoice.currency),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.invoice.number}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function InvoiceDetail({
  id,
  isAdmin,
  isMerchant,
  onClose,
  onUpdated,
}: {
  id: string;
  isAdmin: boolean;
  isMerchant: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [voiding, setVoiding] = useState(false),
    [reason, setReason] = useState('');
  const [review, setReview] = useState<{
    id: string;
    approve: boolean;
  } | null>(null);
  const {
    data,
    error: loadError,
    loading,
    refresh,
  } = useBillingResource<Detail>(`/api/billing/${id}`);
  async function updated() {
    setError('');
    await refresh();
    onUpdated();
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="billing-dialog" style={{ maxWidth: 800 }}>
        <DialogTitle>
          {data?.invoice.direction === 'payable'
            ? tr('기사 지급 명세서')
            : tr('업주 청구 명세서')}
        </DialogTitle>
        <DialogDescription>
          {data?.invoice.number ||
            tr(
              loadError
                ? '명세서를 불러오지 못했습니다.'
                : '명세서를 불러오고 있습니다.',
            )}
        </DialogDescription>
        <Feedback error={error || loadError} />
        <RetryRead
          error={loadError}
          loading={loading || busy}
          retry={refresh}
        />
        {data && (
          <>
            <div className="billing-detail-meta">
              <strong>{data.invoice.partnerName}</strong>
              <span>
                {data.invoice.period} ·{' '}
                {data.invoice.mode === 'monthly' ? tr('월별') : tr('건별')} ·{' '}
                {invoiceStatus(data.invoice)}
              </span>
              <span>
                {tr('결제 기한')}
                {data.invoice.dueDate}
                {tr('(한국 날짜)')}
              </span>
            </div>
            <div className="billing-totals">
              <div>
                <span>{tr('총액')}</span>
                <strong>
                  {formatMoney(
                    data.invoice.total,
                    data.invoice.currency,
                    locale,
                  )}
                </strong>
              </div>
              <div>
                <span>{tr('결제 확인')}</span>
                <strong>
                  {formatMoney(
                    data.invoice.paid,
                    data.invoice.currency,
                    locale,
                  )}
                </strong>
              </div>
              <div>
                <span>{tr('미결제 잔액')}</span>
                <strong>
                  {formatMoney(
                    data.invoice.status === 'void'
                      ? 0
                      : data.invoice.total - data.invoice.paid,
                    data.invoice.currency,
                    locale,
                  )}
                </strong>
              </div>
            </div>
            <InvoiceLedgerLinks data={data} />
            {data.invoice.memo && (
              <p className="billing-hint">{data.invoice.memo}</p>
            )}
            <div className="billing-line-list">
              {data.lines.map((l) => (
                <div key={l.id}>
                  <span>{l.reference}</span>
                  <strong>
                    {formatMoney(l.amount, data.invoice.currency, locale)}
                  </strong>
                </div>
              ))}
            </div>
            <button className="text-button" onClick={() => exportDetail(data)}>
              {tr('명세서 CSV 다운로드')}
            </button>
            <a
              className="btn"
              href={`/billing/${id}/print`}
              target="_blank"
              rel="noreferrer"
            >
              {tr('항편 산출 근거 · 인쇄 / PDF')}
            </a>
            <h3>{tr('입금·지급 내역')}</h3>
            <InvoiceAdjustmentLinks data={data} />
            {!data.payments.length && (
              <p className="billing-hint">
                {tr('등록된 결제 내역이 없습니다.')}
              </p>
            )}
            {data.payments.map((p) => (
              <div className="billing-payment" key={p.id}>
                <div>
                  <strong>
                    {formatMoney(p.amount, data.invoice.currency, locale)}
                  </strong>
                  <span className={`billing-badge ${p.status}`}>
                    {p.status === 'confirmed'
                      ? tr('확인 완료')
                      : p.status === 'pending'
                        ? tr('확인 대기')
                        : tr('반려')}
                  </span>
                  <p>
                    {p.reference} ·{' '}
                    {p.method === 'bank'
                      ? tr('계좌이체')
                      : p.method === 'cash'
                        ? tr('현금')
                        : tr('기타')}{' '}
                    · {formatTime(p.createdAt, undefined, locale)}
                  </p>
                  {p.memo && <p>{p.memo}</p>}
                </div>
                {isAdmin && p.status === 'pending' && (
                  <div className="billing-review">
                    <button
                      className="btn small"
                      disabled={busy}
                      onClick={() => {
                        setReview({ id: p.id, approve: true });
                        setReason('');
                      }}
                    >
                      {tr('입금 확인')}
                    </button>
                    <button
                      className="btn secondary small"
                      disabled={busy}
                      onClick={() => {
                        setReview({ id: p.id, approve: false });
                        setReason('');
                      }}
                    >
                      {tr('반려')}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {(isAdmin || isMerchant) &&
              data.invoice.status === 'issued' &&
              data.invoice.paid < data.invoice.total && (
                <PaymentForm
                  invoice={data.invoice}
                  isAdmin={isAdmin}
                  onSaved={updated}
                />
              )}
            {review && (
              <div className="billing-payment-form">
                <strong>
                  {review.approve
                    ? tr('실제 입금을 확인했습니까?')
                    : tr('입금 요청 반려')}
                </strong>
                <Field
                  label={
                    review.approve ? tr('확인 메모 (선택)') : tr('반려 사유')
                  }
                >
                  <input
                    value={reason}
                    maxLength={500}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </Field>
                <div className="dialog-actions">
                  <button
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => setReview(null)}
                  >
                    {tr('닫기')}
                  </button>
                  <button
                    className="btn small"
                    disabled={busy || (!review.approve && !reason.trim())}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await patch(`/api/billing/${id}/payments`, {
                          paymentId: review.id,
                          approve: review.approve,
                          reason,
                        });
                        setReview(null);
                        await updated();
                      } catch (e) {
                        setError(message(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {review.approve
                      ? tr('확인하여 잔액 반영')
                      : tr('반려 처리')}
                  </button>
                </div>
              </div>
            )}
            <details className="billing-audit">
              <summary>
                {tr('변경 이력 (')}
                {data.events.length})
              </summary>
              {data.events.map((e) => (
                <p key={e.id}>
                  <strong>{e.action}</strong> · {e.actorName} ·{' '}
                  {formatTime(e.createdAt, undefined, locale)}
                  <br />
                  {e.detail}
                </p>
              ))}
            </details>
            {isAdmin &&
              data.invoice.status === 'issued' &&
              data.invoice.paid === 0 && (
                <div className="billing-void">
                  <Field label={tr('명세서 취소 사유')}>
                    <input
                      value={reason}
                      maxLength={500}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={tr(
                        '금액 수정 시 미결제 명세서를 취소하고 재발행',
                      )}
                    />
                  </Field>
                  <button
                    className="text-button danger"
                    disabled={
                      busy ||
                      !reason.trim() ||
                      data.payments.some((p) => p.status === 'pending')
                    }
                    onClick={() => setVoiding(true)}
                  >
                    {tr('미결제 명세서 취소')}
                  </button>
                </div>
              )}
          </>
        )}
        <Confirm
          open={voiding}
          title={tr('명세서를 취소할까요?')}
          description={tr(
            '내역은 보관되며 해당 오더를 새 명세서로 다시 발행할 수 있습니다.',
          )}
          onClose={() => setVoiding(false)}
          busy={busy}
          onConfirm={async () => {
            setBusy(true);
            try {
              await patch(`/api/billing/${id}`, { reason });
              setVoiding(false);
              await updated();
            } catch (e) {
              setError(message(e));
              setVoiding(false);
            } finally {
              setBusy(false);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
