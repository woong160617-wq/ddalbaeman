'use client';
import { useState } from 'react';
import type { ExternalNotice } from '@/domain/integrations/types';
import { externalStageLabel } from '@/domain/integrations/types';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Feedback } from '@/components/shared/controls';
import { Pages } from '@/features/costs/shared';
import { patch, message } from '@/lib/api';
import { downloadCsv } from '@/features/settlement/export';
export function ExternalNoticeInbox({ merchantId }: { merchantId?: string }) {
  const { t: tr } = useAppLocale(),
    [page, setPage] = useState(0),
    [pending, setPending] = useState(false),
    [report, setReport] = useState<ExternalNotice | null>(null),
    [channel, setChannel] = useState(''),
    [receipt, setReceipt] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const {
    data,
    error: loadError,
    refresh,
  } = useBillingResource<{
    rows: ExternalNotice[];
    total: number;
    canReport: boolean;
    canRead: boolean;
  }>(
    '/api/external-notices?' +
      new URLSearchParams({
        page: String(page),
        pending: pending ? '1' : '0',
        merchantId: merchantId || '',
      }),
  );
  return (
    <section className="billing-page">
      <h1>{tr('운송사 자료 · 업체 알림함')}</h1>
      <p>
        {tr(
          '운영자가 수동·파일로 등록하고 반영한 운송 자료입니다. 배송 완료 통보의 수취 서명은 발송건 추적에서 별도로 확인하세요.',
        )}
      </p>
      <Feedback error={tr(error || loadError)} />
      <div className="button-row">
        <button className="btn" disabled={busy} onClick={() => void refresh()}>
          {tr('새로고침')}
        </button>
        {data?.canReport && (
          <>
            <label>
              <input
                type="checkbox"
                checked={pending}
                onChange={(e) => {
                  setPending(e.target.checked);
                  setPage(0);
                }}
              />
              {tr('별도 채널 전달 대기만')}
            </label>
            <button
              className="btn"
              disabled={!data.rows.length || busy}
              onClick={() =>
                downloadCsv('external-notices.csv', [
                  [
                    tr('업체'),
                    tr('운송사'),
                    tr('운송장·마스터 번호'),
                    tr('단계'),
                    tr('발생 시각'),
                    tr('위치'),
                    tr('안내'),
                    tr('철회'),
                    tr('별도 전달 상태'),
                  ],
                  ...data.rows.map((n) => [
                    n.merchantName,
                    n.providerName,
                    n.reference,
                    tr(externalStageLabel(n.stage)),
                    n.occurredAt,
                    n.location,
                    n.note,
                    n.withdrawn ? tr('철회') : tr('유효'),
                    tr(
                      n.externalStatus === 'reported_sent'
                        ? '담당자 전달 확인'
                        : '별도 전달 대기',
                    ),
                  ]),
                ])
              }
            >
              {tr('현재 페이지 전달자료 CSV')}
            </button>
          </>
        )}
      </div>
      {data?.rows.map((n) => (
        <article key={n.id} className="packing-preview">
          <h3>
            {n.reference} · {tr(externalStageLabel(n.stage))}
          </h3>
          <p>
            {n.merchantName} · {n.providerName} · {n.occurredAt} · {n.location}
          </p>
          <p>{n.note}</p>
          {!!n.withdrawn && (
            <p className="packing-note">
              {tr('철회된 자료입니다. 최신 안내를 확인하세요.')}
            </p>
          )}
          <p>
            {tr(n.readAt ? '업체 열람 기록 있음' : '업체 열람 전')} ·{' '}
            {tr(
              n.externalStatus === 'reported_sent'
                ? '담당자 별도 전달 확인'
                : '시스템 내 알림 · 별도 채널 전달 전',
            )}
          </p>
          {n.externalStatus === 'reported_sent' && (
            <p>
              {n.channel} · {n.receipt}
            </p>
          )}
          <div className="button-row">
            {data.canRead && !n.readAt && (
              <button
                className="btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await patch('/api/external-notices', {
                      id: n.id,
                      action: 'read',
                    });
                    void refresh();
                  } catch (e) {
                    setError(message(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {tr('열람 확인')}
              </button>
            )}
            {data.canReport &&
              !n.withdrawn &&
              n.externalStatus === 'pending' && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    setReport(n);
                    setChannel('');
                    setReceipt('');
                    setConfirmed(false);
                  }}
                >
                  {tr('별도 전달 사실 기록')}
                </button>
              )}
          </div>
        </article>
      ))}
      <Pages
        page={page}
        size={30}
        total={data?.total || 0}
        onChange={setPage}
      />
      {report && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await patch('/api/external-notices', {
                id: report.id,
                action: 'report',
                revision: report.revision,
                requestId: crypto.randomUUID(),
                channel,
                receipt,
                confirmed,
              });
              setReport(null);
              void refresh();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <legend>
              {tr('별도 전달 사실 기록')} · {report.reference}
            </legend>
            <p>
              {tr(
                '이 버튼은 메시지를 보내지 않습니다. 별도 채널에서 직접 전달한 뒤 근거를 기록하세요.',
              )}
            </p>
            <Field label={tr('전달 채널')}>
              <input
                required
                maxLength={80}
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              />
            </Field>
            <Field label={tr('전달 근거')}>
              <input
                required
                maxLength={300}
                value={receipt}
                onChange={(e) => setReceipt(e.target.value)}
              />
            </Field>
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              {tr('별도 채널로 직접 전달한 사실을 확인했습니다.')}
            </label>
            <button className="btn primary" disabled={!confirmed}>
              {tr('전달 기록 저장')}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => setReport(null)}
            >
              {tr('닫기')}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
