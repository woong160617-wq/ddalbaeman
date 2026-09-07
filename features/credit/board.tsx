'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Feedback } from '@/components/shared/controls';
import type { CreditBalance, CreditRequest } from '@/domain/credit';
import type { Member, Partner } from '@/domain/types';
import {
  currencyOptions,
  formatMoney,
  majorAmount,
  type Currency,
} from '@/domain/money';
import { financialAccess, supervisor } from '@/domain/staff';
import { downloadCsv } from '@/features/settlement/export';
import { CreditAccountForm } from './account-form';
import { CreditRequests } from './requests';
interface Data {
  merchantId: string;
  balances: CreditBalance[];
  requests: CreditRequest[];
  events: {
    id: string;
    action: string;
    detail: string;
    actorName: string;
    createdAt: string;
  }[];
}
export function CreditBoard({
  member,
  merchants,
  merchantId: fixed,
  preview = false,
  onOrder,
}: {
  member: Member;
  merchants: Partner[];
  merchantId?: string;
  preview?: boolean;
  onOrder: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale(),
    [selected, setSelected] = useState(
      fixed || member.partnerId || merchants[0]?.id || '',
    ),
    [currency, setCurrency] = useState<Currency>('KRW'),
    [page, setPage] = useState(0);
  const merchantId = fixed || member.partnerId || selected,
    { data, error, refresh } = useLiveResource<Data>(
      merchantId
        ? '/api/credit?' +
            new URLSearchParams({ merchantId, page: String(page) })
        : null,
    );
  const balance = data?.balances.find((r) => r.currency === currency),
    canEdit = member.role === 'admin' && !preview && financialAccess(member),
    canReview = !preview && supervisor(member);
  return (
    <section className="billing-page">
      <h1>{tr('외상 한도 · 연체 관리')}</h1>
      <p>
        {tr(
          '미청구 접수액 + 정산서 미수액 + 추가 차액 미수액을 한도에 반영합니다. 환급 예정액은 별도로 표시하며 한도에서 자동 차감하지 않습니다.',
        )}
      </p>
      <Feedback error={error} />
      {!fixed && member.role === 'admin' && (
        <Choice
          label={tr('화주 선택')}
          value={selected}
          onChange={(v) => {
            setSelected(v);
            setPage(0);
          }}
          items={merchants.map((p) => ({ value: p.id, label: p.name }))}
        />
      )}
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              {[
                '통화',
                '미청구 접수액',
                '정산서 미수',
                '추가 차액 미수',
                '총 사용 한도',
                '외상 한도',
                '잔여 한도',
                '연체 미수',
              ].map((k) => (
                <th key={k}>{tr(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.balances.map((r) => (
              <tr key={r.currency}>
                <td>{r.currency}</td>
                <td>{formatMoney(r.unbilled, r.currency, locale)}</td>
                <td>{formatMoney(r.invoiced, r.currency, locale)}</td>
                <td>{formatMoney(r.adjustments, r.currency, locale)}</td>
                <td>{formatMoney(r.exposure, r.currency, locale)}</td>
                <td>
                  {r.account?.enabled
                    ? formatMoney(r.account.limitMinor, r.currency, locale)
                    : tr('제한 없음')}
                </td>
                <td>
                  {r.account?.enabled
                    ? formatMoney(
                        r.account.limitMinor - r.exposure,
                        r.currency,
                        locale,
                      )
                    : '—'}
                </td>
                <td>{formatMoney(r.overdue, r.currency, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>{tr('연체 기간별 미수')}</h2>
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              {[
                '통화',
                '기준일',
                '1~30일',
                '31~60일',
                '61~90일',
                '91일 이상',
                '환급 예정',
              ].map((k) => (
                <th key={k}>{tr(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.balances.map((r) => (
              <tr key={r.currency}>
                <td>{r.currency}</td>
                <td>{r.today}</td>
                {[r.days30, r.days60, r.days90, r.daysOver90, r.refundDue].map(
                  (n, i) => (
                    <td key={i}>{formatMoney(n, r.currency, locale)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="btn"
        onClick={() =>
          downloadCsv('credit-aging.csv', [
            [
              tr('통화'),
              tr('기준일'),
              tr('미청구 접수액'),
              tr('정산서 미수'),
              tr('추가 차액 미수'),
              tr('연체 미수'),
              tr('1~30일'),
              tr('31~60일'),
              tr('61~90일'),
              tr('91일 이상'),
            ],
            ...(data?.balances || []).map((r) => [
              r.currency,
              r.today,
              ...[
                r.unbilled,
                r.invoiced,
                r.adjustments,
                r.overdue,
                r.days30,
                r.days60,
                r.days90,
                r.daysOver90,
              ].map((v) => majorAmount(v, r.currency)),
            ]),
          ])
        }
      >
        {tr('미수·연체 CSV')}
      </button>
      <Choice
        label={tr('조건 통화')}
        value={currency}
        onChange={(v) => setCurrency(v as Currency)}
        items={currencyOptions}
      />
      {balance?.account && (
        <p>
          {tr('명세서 발행 후 최대 결제 기한(일)')} · {balance.account.dueDays}{' '}
          · {tr('오늘 발행 시 결제 기한')} {balance.recommendedDue} ·{' '}
          {balance.account.timezone}
        </p>
      )}
      {canEdit && balance && (
        <CreditAccountForm
          key={merchantId + currency + (balance.account?.revision || '')}
          merchantId={merchantId}
          currency={currency}
          account={balance.account}
          onSaved={() => void refresh()}
        />
      )}
      {data && (
        <CreditRequests
          rows={data.requests}
          review={canReview}
          onUpdated={() => void refresh()}
          onOrder={onOrder}
        />
      )}
      <div className="button-row">
        <button
          className="btn"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="btn"
          disabled={!data || data.requests.length < 30}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {canEdit && (
        <>
          <h2>{tr('외상 조건·승인 변경 이력')}</h2>
          {data?.events.map((e) => (
            <p key={e.id}>
              {e.createdAt} · {e.actorName} · {tr(e.action)} · {e.detail}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
