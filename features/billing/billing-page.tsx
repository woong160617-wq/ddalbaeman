'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Plus, RefreshCw, ReceiptText } from 'lucide-react';
import { Choice, Empty, Feedback } from '@/components/shared/controls';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  billingModes,
  billingToday,
  invoiceStatus,
  type BillingData,
  type BillingMode,
} from '@/domain/billing';
import { formatMoney } from '@/domain/money';
import type { Workspace, Role } from '@/domain/types';
import { patch, message } from '@/lib/api';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { InvoiceForm } from './invoice-form';
import { InvoiceDetail } from './invoice-detail';
import { SettlementPanel } from '@/features/settlement/settlement-panel';
export function BillingPage({
  workspace,
  role,
  partnerId,
}: {
  workspace: Workspace;
  role: Role;
  partnerId?: string;
}) {
  const { t: tr, locale } = useAppLocale();
  const [period, setPeriod] = useState(billingToday().slice(0, 7)),
    [page, setPage] = useState(0),
    [mode, setMode] = useState('all');
  const [selected, setSelected] = useState(''),
    [creating, setCreating] = useState(false),
    [saving, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  const isAdmin = role === 'admin' && workspace.member.role === 'admin';
  const params = new URLSearchParams({
    period,
    mode,
    page: String(page),
    ...(role !== 'admin'
      ? {
          partnerId: partnerId || '',
          direction: role === 'merchant' ? 'receivable' : 'payable',
        }
      : {}),
  });
  const {
    data,
    error: loadError,
    loading,
    refresh,
  } = useBillingResource<BillingData>(
    role !== 'admin' && !partnerId ? null : `/api/billing?${params}`,
  );
  const busy = saving || loading;
  const invoices =
    data?.invoices.filter((i) => mode === 'all' || i.mode === mode) || [];
  return (
    <section className="billing-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('정산 · 결제')}</p>
          <h1>
            {role === 'driver'
              ? tr('운송비 지급 내역')
              : role === 'merchant'
                ? tr('운송비 청구·결제')
                : tr('정산·결제 관리')}
          </h1>
          <p>
            {tr(
              '오더별 청구부터 월말 합산까지, 결제 흐름을 한곳에서 확인하세요.',
            )}
          </p>
        </div>
        {isAdmin && (
          <button className="btn" onClick={() => setCreating(true)}>
            <Plus size={17} />
            {tr('명세서 발행')}
          </button>
        )}
      </div>
      <div className="billing-notice">
        <ReceiptText size={20} />
        <p>
          {tr(
            'KRW · CNY · USD · VND 지원. 명세서 발행과 실제 입금·지급 기록을 관리합니다. 계좌이체·카드 결제는 외부에서 진행한 뒤 기록하세요.',
          )}
        </p>
      </div>
      <div className="billing-toolbar">
        {role !== 'driver' && (
          <a className="btn secondary" href="?view=remeasurements">
            {tr('실측 승인 · 추가 청구 · 환급 내역')}
          </a>
        )}
        <label>
          {tr('정산월')}{' '}
          <input
            aria-label={tr('명세서 정산월')}
            type="month"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {role !== 'admin' && partnerId && data && (
          <label className="billing-preference">
            {tr('기본 결제 방식')}{' '}
            <Choice
              label={tr('기본 결제 방식')}
              value={data.preference}
              disabled={busy}
              items={billingModes}
              onChange={async (value) => {
                setBusy(true);
                setSuccess('');
                try {
                  await patch('/api/billing', {
                    partnerId,
                    mode: value as BillingMode,
                  });
                  await refresh();
                  setSuccess(
                    '기본 결제 방식을 저장했습니다. 앞으로 발행할 명세서에 사용되며 기존 명세서는 유지됩니다.',
                  );
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
        )}
        <button
          className="text-button"
          disabled={busy}
          onClick={() => void refresh()}
        >
          <RefreshCw size={15} />
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={error || loadError} success={tr(success)} />
      <SettlementPanel
        workspace={workspace}
        role={role}
        partnerId={partnerId}
        period={period}
        onIssued={(id) => {
          setSelected(id);
          void refresh();
        }}
      />
      <Tabs
        value={mode}
        onValueChange={(v) => {
          setMode(v);
          setPage(0);
        }}
      >
        <TabsList>
          <TabsTrigger value="all">{tr('전체')}</TabsTrigger>
          <TabsTrigger value="per_order">{tr('건별 결제')}</TabsTrigger>
          <TabsTrigger value="monthly">{tr('월별 결제')}</TabsTrigger>
        </TabsList>
      </Tabs>
      {!data && busy ? (
        <output>{tr('명세서를 불러오는 중…')}</output>
      ) : invoices.length ? (
        <div className="billing-table-wrap">
          <table className="billing-table">
            <thead>
              <tr>
                <th>{tr('거래처 / 명세서')}</th>
                <th>{tr('정산 구분')}</th>
                <th>{tr('총액')}</th>
                <th>{tr('미결제 잔액')}</th>
                <th>{tr('결제 기한')}</th>
                <th>{tr('상태')}</th>
                <th>{tr('상세')}</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td>
                    <strong>{i.partnerName}</strong>
                    <small title={i.number}>{i.number.slice(0, 24)}…</small>
                  </td>
                  <td>
                    {i.direction === 'receivable'
                      ? tr('업주 청구')
                      : tr('기사 지급')}
                    <small>
                      {i.mode === 'monthly' ? tr('월별') : tr('건별')} ·{' '}
                      {i.currency}
                    </small>
                  </td>
                  <td>{formatMoney(i.total, i.currency, locale)}</td>
                  <td className="billing-balance">
                    {formatMoney(
                      i.status === 'void' ? 0 : i.total - i.paid,
                      i.currency,
                      locale,
                    )}
                  </td>
                  <td>
                    {i.dueDate}
                    {i.status === 'issued' &&
                      i.paid < i.total &&
                      i.dueDate < billingToday() && (
                        <small className="danger">{tr('기한 경과')}</small>
                      )}
                  </td>
                  <td>
                    <span
                      className={`billing-badge ${i.status === 'void' ? 'rejected' : i.paid >= i.total ? 'confirmed' : 'pending'}`}
                    >
                      {invoiceStatus(i)}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn secondary small"
                      aria-label={tr('{0} {1} 명세서 보기', {
                        '0': i.partnerName,
                        '1': i.number,
                      })}
                      onClick={() => setSelected(i.id)}
                    >
                      {tr('상세')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title={tr('표시할 명세서가 없습니다.')}
          description={
            isAdmin
              ? tr(
                  '명세서를 발행하면 이곳에서 입금·지급과 잔액을 관리할 수 있습니다.',
                )
              : tr(
                  '관리자가 명세서를 발행하면 건별·월별 내역과 결제 기한을 확인할 수 있습니다.',
                )
          }
        />
      )}
      {data && data.totalCount > 50 && (
        <div className="billing-pagination">
          <button
            className="btn secondary small"
            disabled={!page || busy}
            onClick={() => setPage((p) => p - 1)}
          >
            {tr('이전')}
          </button>
          <span>
            {page + 1} / {Math.ceil(data.totalCount / 50)}
            {tr('페이지 · 전체')} {data.totalCount}
            {tr('건')}
          </span>
          <button
            className="btn secondary small"
            disabled={(page + 1) * 50 >= data.totalCount || busy}
            onClick={() => setPage((p) => p + 1)}
          >
            {tr('다음')}
          </button>
        </div>
      )}
      {creating && (
        <InvoiceForm
          partners={workspace.partners}
          period={period}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setSelected(id);
            void refresh();
          }}
        />
      )}
      {selected && (
        <InvoiceDetail
          key={selected}
          id={selected}
          isAdmin={isAdmin}
          isMerchant={workspace.member.role === 'merchant'}
          onClose={() => setSelected('')}
          onUpdated={() => void refresh()}
        />
      )}
    </section>
  );
}
