'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import { Field, Feedback, Confirm } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type {
  MeasurementDetail,
  MeasurementReview,
} from '@/domain/remeasurements/types';
import { formatMoney } from '@/domain/money';
import { formatTime } from '@/domain/orders';
import { patch, message } from '@/lib/api';
import { MeasurementForm } from './form';
import { PriceComparison } from './summary';
import { AdjustmentList } from './adjustments';
export const measurementStatus = {
  pending: '승인 대기',
  approved: '승인 완료',
  rejected: '반려',
};
export function MeasurementPanel({
  orderId,
  admin,
  onUpdated = () => {},
  onEditingChange = () => {},
}: {
  orderId: string;
  admin: boolean;
  onUpdated?: () => void;
  onEditingChange?: (v: boolean) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const { data, error, refresh } = useBillingResource<MeasurementDetail>(
    `/api/orders/${orderId}/remeasurements`,
  );
  const [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(''),
    [reason, setReason] = useState(''),
    [review, setReview] = useState<{
      r: MeasurementReview;
      approve: boolean;
    } | null>(null);
  useEffect(() => {
    onEditingChange(editing || busy || !!review);
    return () => onEditingChange(false);
  }, [editing, busy, review, onEditingChange]);
  function saved() {
    setEditing(false);
    setReview(null);
    void refresh();
    onUpdated();
  }
  return (
    <section className="remeasurement-panel">
      <Feedback error={failure || error} />
      {!data ? (
        <p>
          {error
            ? tr('실측 정보를 불러오지 못했습니다.')
            : tr('실측 정보를 불러오고 있습니다…')}
        </p>
      ) : (
        <>
          <div className="button-row">
            <h3>{tr('입고 실측 · 차액 승인')}</h3>
            <button
              className="btn secondary small"
              disabled={editing || busy || !!review}
              onClick={() => void refresh()}
            >
              {tr('새로고침')}
            </button>
            <a
              className="btn secondary small"
              target="_blank"
              rel="noreferrer"
              href={`/remeasurements/${orderId}/print`}
            >
              {tr('실측·차액 내역 인쇄 / PDF')}
            </a>
          </div>
          <PriceComparison
            before={data.original}
            after={data.current}
            currency={data.order.currency}
            beforeLabel={tr('접수 원본')}
            afterLabel={tr('현재 승인 기준')}
          />
          {data.reviews.some((r) => r.status === 'pending') && (
            <p className="measurement-notice">
              {tr(
                '실측 승인 대기 중입니다. 기존 운임은 유지되며 새 청구서는 검토 후 발행할 수 있습니다.',
              )}
            </p>
          )}
          {admin &&
            !editing &&
            !data.reviews.some((r) => r.status === 'pending') &&
            ['arrived', 'received'].includes(data.order.status) && (
              <button className="btn" onClick={() => setEditing(true)}>
                {tr('창고 실측 등록')}
              </button>
            )}
          {editing && (
            <MeasurementForm
              data={data}
              onSaved={saved}
              onClose={() => setEditing(false)}
            />
          )}
          {!data.reviews.length && (
            <p className="empty-small">
              {tr(
                '실측 이력이 없습니다. 관리자가 창고 도착 후 실측과 증빙을 등록할 수 있습니다.',
              )}
            </p>
          )}
          {data.reviews.map((r) => (
            <article key={r.id} className="measurement-card">
              <header>
                <strong>{measurementStatus[r.status]}</strong>
                <span>
                  {formatTime(r.createdAt, undefined, locale)} · {r.createdName}
                </span>
              </header>
              <p>{r.reason}</p>
              <PriceComparison
                before={r.before}
                after={r.after}
                currency={r.currency}
              />
              <p className="measurement-delta">
                {tr('차액')}
                {formatMoney(r.delta, r.currency, locale)}
              </p>
              <div className="button-row">
                {r.evidenceIds.map((id) => (
                  <a
                    className="text-button"
                    key={id}
                    href={`/api/orders/${orderId}/remeasurements/evidence?fileId=${id}`}
                  >
                    {data.evidence.find((f) => f.id === id)?.name ||
                      tr('실측 증빙')}
                  </a>
                ))}
              </div>
              {r.status === 'pending' && (
                <div className="measurement-review">
                  <Field
                    label={
                      admin
                        ? tr('관리자 승인 근거 또는 반려 사유')
                        : tr('확인 의견 또는 반려 사유')
                    }
                  >
                    <textarea
                      value={reason}
                      maxLength={1000}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={
                        admin
                          ? tr('예: 화주 담당자와 실측 차액 확인 완료')
                          : tr('예: 계근표를 확인했고 차액에 동의합니다.')
                      }
                    />
                  </Field>
                  <div className="button-row">
                    <button
                      className="btn"
                      disabled={busy || !reason.trim()}
                      onClick={() => setReview({ r, approve: true })}
                    >
                      {admin ? tr('근거를 남기고 승인') : tr('실측·차액 승인')}
                    </button>
                    <button
                      className="btn secondary"
                      disabled={busy || !reason.trim()}
                      onClick={() => setReview({ r, approve: false })}
                    >
                      {tr('반려')}
                    </button>
                  </div>
                </div>
              )}
              {r.reviewedAt && (
                <p>
                  {r.reviewedName} ·{' '}
                  {formatTime(r.reviewedAt, undefined, locale)}
                  <br />
                  {r.reviewReason}
                </p>
              )}
            </article>
          ))}
          <AdjustmentList data={data} admin={admin} onSaved={saved} />
        </>
      )}
      <Confirm
        open={!!review}
        title={
          review?.approve
            ? tr('실측 차액을 승인할까요?')
            : tr('실측 요청을 반려할까요?')
        }
        description={
          review
            ? tr('{0} · {1}', {
                '0': formatMoney(review.r.delta, review.r.currency, locale),
                '1': review.approve
                  ? tr(
                      '청구 전 금액 또는 별도 추가 청구·환급 전표에 반영됩니다.',
                    )
                  : tr('기존 승인 기준을 유지합니다.'),
              })
            : ''
        }
        busy={busy}
        onClose={() => setReview(null)}
        onConfirm={async () => {
          if (!review) return;
          setBusy(true);
          setFailure('');
          try {
            await patch(`/api/orders/${orderId}/remeasurements`, {
              reviewId: review.r.id,
              approve: review.approve,
              expectedDelta: review.r.delta,
              reason,
            });
            setReason('');
            saved();
          } catch (e) {
            setFailure(message(e));
            setReview(null);
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}
