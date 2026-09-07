'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Feedback } from '@/components/shared/controls';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { formatMoney, type Currency } from '@/domain/money';
import { formatTime } from '@/domain/orders';
import { MeasurementPanel, measurementStatus } from './panel';
interface Queue {
  rows: {
    id: string;
    orderId: string;
    currency: Currency;
    delta: number;
    status: keyof typeof measurementStatus;
    createdAt: string;
    reason: string;
    reference: string;
    merchantName: string;
    adjustmentAmount: number | null;
    settled: number | null;
  }[];
  total: number;
}
export function MeasurementBoard({
  admin,
  merchantId,
  onUpdated,
}: {
  admin: boolean;
  merchantId?: string;
  onUpdated: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [status, setStatus] = useState('pending'),
    [page, setPage] = useState(0),
    [q, setQ] = useState(''),
    [selected, setSelected] = useState(''),
    [editing, setEditing] = useState(false);
  const params = new URLSearchParams({
    status,
    page: String(page),
    q,
    ...(merchantId ? { merchantId } : {}),
  });
  const { data, error, refresh } = useBillingResource<Queue>(
    `/api/remeasurements?${params}`,
  );
  return (
    <section className="billing-page">
      <div className="page-heading">
        <div>
          <h1>{tr('입고 실측 · 차액 승인')}</h1>
          <p>
            {admin
              ? tr(
                  '오더 상세에서 실측을 등록하고 화주별 승인·추가 청구·환급을 관리하세요.',
                )
              : tr('실측 증빙과 운임 차액을 확인하고 승인 또는 반려하세요.')}
          </p>
        </div>
        <button className="btn secondary" onClick={() => void refresh()}>
          {tr('새로고침')}
        </button>
      </div>
      <div className="billing-toolbar">
        <Choice
          label={tr('실측 상태')}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
          items={[
            { value: 'pending', label: tr('승인 대기') },
            { value: 'approved', label: tr('승인 완료') },
            { value: 'rejected', label: tr('반려') },
            { value: 'all', label: tr('전체 이력') },
          ]}
        />
        <input
          aria-label={tr('실측 오더 번호 검색')}
          placeholder={tr('오더 번호 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
      </div>
      <Feedback error={tr(error)} />
      {data && (
        <>
          <p>
            {data.total}
            {tr('건')}
          </p>
          {!data.rows.length && (
            <p className="empty-small">
              {tr('선택한 조건에 해당하는 실측 요청이 없습니다.')}
            </p>
          )}
          <div className="measurement-queue">
            {data.rows.map((r) => (
              <button
                className="measurement-card"
                key={r.id}
                onClick={() => setSelected(r.orderId)}
              >
                <strong>
                  {r.reference} · {r.merchantName}
                </strong>
                <span>
                  {measurementStatus[r.status]}
                  {tr('· 차액')} {formatMoney(r.delta, r.currency, locale)}
                </span>
                <span>{r.reason}</span>
                <small>{formatTime(r.createdAt, undefined, locale)}</small>
                {r.adjustmentAmount !== null && (
                  <span>
                    {r.adjustmentAmount > 0 ? tr('추가 청구') : tr('환급')}
                    {tr('잔액')}{' '}
                    {formatMoney(
                      Math.abs(r.adjustmentAmount) - (r.settled || 0),
                      r.currency,
                      locale,
                    )}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="button-row">
            <button
              className="btn secondary"
              disabled={!page}
              onClick={() => setPage((p) => p - 1)}
            >
              {tr('이전')}
            </button>
            <span>
              {page + 1}
              {tr('페이지')}
            </span>
            <button
              className="btn secondary"
              disabled={(page + 1) * 50 >= data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              {tr('다음')}
            </button>
          </div>
        </>
      )}
      <Dialog
        open={!!selected}
        onOpenChange={(v) => {
          if (!v && !editing) setSelected('');
        }}
      >
        <DialogContent
          className="order-detail-dialog"
          style={{ maxWidth: 950 }}
        >
          <DialogTitle>{tr('실측·차액 검토')}</DialogTitle>
          <DialogDescription>
            {tr('증빙과 적용 금액, 승인 이력을 확인하세요.')}
          </DialogDescription>
          {selected && (
            <MeasurementPanel
              key={selected}
              orderId={selected}
              admin={admin}
              onEditingChange={setEditing}
              onUpdated={() => {
                void refresh();
                onUpdated();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
