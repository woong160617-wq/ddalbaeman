'use client';
import { useState } from 'react';
import type { Member } from '@/domain/types';
import type { Voucher, LedgerSettlement } from '@/domain/ledger';
import { supervisor } from '@/domain/staff';
import { billingToday } from '@/domain/billing';
import { formatMoney, majorAmount } from '@/domain/money';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { downloadCsv } from '@/features/settlement/export';
import { VoucherForm } from './voucher-form';
import { VoucherSettlementForm } from './settlement-form';
import { ClosingPanel } from './closing-panel';
function VoucherPanel({
  id,
  canWrite,
  onSaved,
}: {
  id: string;
  canWrite: boolean;
  onSaved: () => void;
}) {
  const { t: tr, locale } = useAppLocale(),
    { data, error, refresh } = useLiveResource<{
      voucher: Voucher;
      settlements: LedgerSettlement[];
    }>('/api/ledger/' + id);
  if (!data) return <Feedback error={error} />;
  const v = data.voucher;
  return (
    <section className="panel">
      <h2>{v.number}</h2>
      <p>
        {v.partnerName} ·{' '}
        {tr(v.direction === 'receivable' ? '받을 금액' : '지급할 금액')} ·{' '}
        {formatMoney(v.amount - v.settled, v.currency, locale)} · {v.period}
      </p>
      <p>
        {v.reason} · {v.reference} · {v.createdName}
      </p>
      <Feedback error={error} />
      {canWrite && v.amount > v.settled && (
        <VoucherSettlementForm
          key={v.id}
          voucher={v}
          onSaved={() => {
            void refresh();
            onSaved();
          }}
        />
      )}
      <h3>{tr('전표 처리 이력')}</h3>
      <p>{tr('최근 500개 처리 이력입니다.')}</p>
      {data.settlements.map((s) => (
        <p key={s.id}>
          {s.businessDate} ·{' '}
          {tr(s.kind === 'offset' ? '상계' : '실제 입출금 기록')} ·{' '}
          {formatMoney(s.amount, v.currency, locale)} · {s.reference} ·{' '}
          {s.reason} · {s.actorName}
        </p>
      ))}
      <button
        className="btn"
        onClick={() =>
          downloadCsv(v.number + '-history.csv', [
            [
              tr('전표'),
              tr('처리 방식'),
              tr('업무 날짜'),
              tr('금액'),
              tr('통화'),
              tr('참조'),
              tr('사유'),
            ],
            ...data.settlements.map((s) => [
              v.number,
              s.kind,
              s.businessDate,
              majorAmount(s.amount, v.currency),
              v.currency,
              s.reference,
              s.reason,
            ]),
          ])
        }
      >
        {tr('처리 이력 CSV')}
      </button>
    </section>
  );
}
export function LedgerBoard({
  member,
  preview = false,
  partnerId,
}: {
  member: Member;
  preview?: boolean;
  partnerId?: string;
}) {
  const { t: tr, locale } = useAppLocale(),
    [period, setPeriod] = useState(() => billingToday().slice(0, 7)),
    [page, setPage] = useState(0),
    [q, setQ] = useState(''),
    [selected, setSelected] = useState(''),
    [tab, setTab] = useState('vouchers'),
    { data, error, refresh } = useLiveResource<{
      rows: Voucher[];
      total: number;
    }>(
      '/api/ledger?' +
        new URLSearchParams({
          period,
          page: String(page),
          q,
          ...(partnerId ? { partnerId } : {}),
        }),
    ),
    canWrite = supervisor(member) && !preview;
  return (
    <section className="billing-page">
      <h1>{tr('월 마감 · 조정·환불 전표')}</h1>
      <p>
        {tr(
          '회계월은 한국 시간 기준입니다. 원본 금액은 보존하고 후속 조정과 실제 입출금·상계를 별도로 기록합니다.',
        )}
      </p>
      <div className="form-grid">
        <Field label={tr('회계월')}>
          <input
            type="month"
            required
            value={period}
            onChange={(e) => {
              if (e.target.value) {
                setPeriod(e.target.value);
                setPage(0);
              }
            }}
          />
        </Field>
        {member.role === 'admin' && !preview && (
          <Choice
            label={tr('업무 선택')}
            value={tab}
            onChange={setTab}
            items={[
              { value: 'vouchers', label: tr('조정·환불 전표') },
              { value: 'closing', label: tr('월 마감·환산 보고') },
            ]}
          />
        )}
      </div>
      {tab === 'closing' && member.role === 'admin' ? (
        <ClosingPanel key={period} period={period} canWrite={canWrite} />
      ) : (
        <>
          <Feedback error={error} />
          {canWrite && (
            <VoucherForm
              key={period}
              period={period}
              onSaved={() => void refresh()}
            />
          )}
          <Field label={tr('전표·증빙·거래처 검색')}>
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
          </Field>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {[
                    '전표',
                    '거래처',
                    '방향',
                    '금액',
                    '미결 잔액',
                    '결제 기한',
                  ].map((k) => (
                    <th key={k}>{tr(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data?.rows.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setSelected(v.id)}
                      >
                        {v.number}
                      </button>
                    </td>
                    <td>{v.partnerName}</td>
                    <td>
                      {tr(
                        v.direction === 'receivable'
                          ? '받을 금액'
                          : '지급할 금액',
                      )}
                    </td>
                    <td>{formatMoney(v.amount, v.currency, locale)}</td>
                    <td>
                      {formatMoney(v.amount - v.settled, v.currency, locale)}
                    </td>
                    <td>{v.dueDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="button-row">
            <button
              className="btn"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              {tr('이전')}
            </button>
            <span>
              {page + 1} · {data?.total || 0}
              {tr('건')}
            </span>
            <button
              className="btn"
              disabled={(page + 1) * 50 >= (data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              {tr('다음')}
            </button>
            <button
              className="btn"
              onClick={() =>
                downloadCsv(
                  'vouchers-' + period + '-page' + (page + 1) + '.csv',
                  [
                    [
                      tr('전표'),
                      tr('거래처'),
                      tr('방향'),
                      tr('통화'),
                      tr('금액'),
                      tr('미결 잔액'),
                      tr('사유'),
                    ],
                    ...(data?.rows || []).map((v) => [
                      v.number,
                      v.partnerName,
                      v.direction,
                      v.currency,
                      majorAmount(v.amount, v.currency),
                      majorAmount(v.amount - v.settled, v.currency),
                      v.reason,
                    ]),
                  ],
                )
              }
            >
              {tr('현재 페이지 CSV')}
            </button>
          </div>
          {selected && (
            <VoucherPanel
              key={selected}
              id={selected}
              canWrite={canWrite}
              onSaved={() => void refresh()}
            />
          )}
        </>
      )}
    </section>
  );
}
