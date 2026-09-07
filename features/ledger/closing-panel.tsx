'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback, Confirm } from '@/components/shared/controls';
import {
  currencyOptions,
  formatMoney,
  majorAmount,
  type Currency,
} from '@/domain/money';
import {
  convertMinor,
  type CloseRow,
  type FxRate,
  type LedgerClose,
} from '@/domain/ledger';
import { billingToday } from '@/domain/billing';
import { post, message } from '@/lib/api';
import { downloadCsv } from '@/features/settlement/export';
import { FxForm } from './fx-form';
const fields = [
    'revenue',
    'purchase',
    'collected',
    'disbursed',
    'receivable',
    'payable',
  ] as const,
  labels = ['매출', '매입', '수금', '지급', '미수 잔액', '미지급 잔액'];
interface Data {
  rows: CloseRow[];
  rates: FxRate[];
  closed: LedgerClose | null;
  closes: LedgerClose[];
}
export function ClosingPanel({
  period,
  canWrite,
}: {
  period: string;
  canWrite: boolean;
}) {
  const { t: tr, locale } = useAppLocale(),
    {
      data,
      error: loadError,
      refresh,
    } = useLiveResource<Data>('/api/ledger/report?period=' + period),
    [report, setReport] = useState<Currency>('KRW'),
    [reason, setReason] = useState(''),
    [requestId] = useState(() => crypto.randomUUID()),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    currency = data?.closed?.reportCurrency || report;
  const converted = data?.rows.map((r) => {
      const rate =
        r.currency === currency
          ? '1'
          : data.rates.find(
              (x) => x.fromCurrency === r.currency && x.toCurrency === currency,
            )?.rate;
      try {
        return {
          currency: r.currency,
          values: fields.map((k) =>
            r[k] === 0
              ? 0
              : rate
                ? convertMinor(r[k], r.currency, currency, rate)
                : null,
          ),
        };
      } catch {
        return { currency: r.currency, values: fields.map(() => null) };
      }
    }),
    totals = fields.map((_, i) => {
      const values = converted?.map((r) => r.values[i]);
      if (!values || values.some((x) => x === null)) return null;
      const sum = values.reduce<number>((a, b) => a + (b || 0), 0);
      return Number.isSafeInteger(sum) ? sum : null;
    });
  return (
    <>
      <h2>
        {tr('월 마감·환산 보고')} · {period}
      </h2>
      <p>
        {tr(
          '매출·매입과 입출금은 선택 월 기준, 미결 잔액은 조회 또는 마감 실행 시점 기준입니다. 마감 자료는 이후 수금에도 바뀌지 않습니다.',
        )}
      </p>
      <p>
        {tr(
          '이 보고는 운송 명세서·실측 차액·공급처 원가·조정 전표를 집계합니다. 세금 신고서나 전체 회계 장부를 대체하지 않습니다.',
        )}
      </p>
      <Feedback error={error || loadError} />
      {data?.closed && (
        <p className="notice-banner">
          {tr('마감 완료')} · {data.closed.actorName} · {data.closed.createdAt}{' '}
          · {data.closed.reason}
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>{tr('원통화')}</th>
              {labels.map((l) => (
                <th key={l}>{tr(l)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.currency}>
                <td>{r.currency}</td>
                {fields.map((k) => (
                  <td key={k}>{formatMoney(r[k], r.currency, locale)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Choice
        label={tr('보고통화')}
        value={currency}
        onChange={(v) => {
          if (!data?.closed) setReport(v as Currency);
        }}
        items={currencyOptions}
      />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>{tr('환산 합계')}</th>
              {labels.map((l) => (
                <th key={l}>{tr(l)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{currency}</td>
              {totals.map((v, i) => (
                <td key={fields[i]}>
                  {v === null
                    ? tr('환율·금액 확인 필요')
                    : formatMoney(v, currency, locale)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <button
        className="btn"
        onClick={() =>
          downloadCsv('close-' + period + '.csv', [
            [
              tr('회계월'),
              tr('원통화'),
              ...labels.map((l) => tr(l)),
              tr('보고통화'),
              ...labels.map((l) => tr('환산') + ' ' + tr(l)),
              tr('기준'),
            ],
            ...(data?.rows || []).map((r, i) => [
              period,
              r.currency,
              ...fields.map((k) => majorAmount(r[k], r.currency)),
              currency,
              ...(converted?.[i].values || []).map((v) =>
                v === null ? '' : majorAmount(v, currency),
              ),
              data?.closed?.createdAt || tr('현재 조회'),
            ]),
          ])
        }
      >
        {tr('마감·환산 CSV')}
      </button>
      <h3>{tr('확정 환율·출처')}</h3>
      {data?.rates.map((r) => (
        <p key={r.id}>
          {r.fromCurrency} → {r.toCurrency} · {r.rate} · {r.rateDate} ·{' '}
          {r.source} · {r.reason}
        </p>
      ))}
      <button
        className="btn"
        onClick={() =>
          downloadCsv('fx-' + period + '.csv', [
            [
              tr('회계월'),
              tr('원통화'),
              tr('보고통화'),
              tr('환율'),
              tr('기준일'),
              tr('출처'),
              tr('근거'),
            ],
            ...(data?.rates || []).map((r) => [
              period,
              r.fromCurrency,
              r.toCurrency,
              r.rate,
              r.rateDate,
              r.source,
              r.reason,
            ]),
          ])
        }
      >
        {tr('환율 근거 CSV')}
      </button>
      {canWrite && !data?.closed && (
        <>
          <FxForm key={period} period={period} onSaved={() => void refresh()} />
          <Field label={tr('마감 사유')}>
            <textarea
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <button
            className="btn btn-primary"
            disabled={
              !reason.trim() ||
              period >= billingToday().slice(0, 7) ||
              totals.some((x) => x === null)
            }
            onClick={() => setConfirm(true)}
          >
            {tr('이 월 마감')}
          </button>
          <p>
            {tr(
              '지난 월만 마감할 수 있습니다. 마감 후 수정은 열린 월의 후속 전표로 기록하세요.',
            )}
          </p>
        </>
      )}
      <h3>{tr('최근 마감 이력')}</h3>
      {data?.closes.map((c) => (
        <p key={c.id}>
          {c.period} · {c.reportCurrency} · {c.actorName} · {c.createdAt}
        </p>
      ))}
      <Confirm
        open={confirm}
        onClose={() => {
          if (!busy) setConfirm(false);
        }}
        title={tr('월 마감 확정')}
        description={
          period +
          ' · ' +
          tr('현재 집계와 환율을 보존하고 해당 월 변경을 잠급니다.')
        }
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          setError('');
          try {
            await post('/api/ledger/close', {
              requestId,
              period,
              reportCurrency: currency,
              reason,
            });
            setConfirm(false);
            await refresh();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
