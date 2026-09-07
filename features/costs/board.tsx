'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import Link from 'next/link';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { billingToday } from '@/domain/billing';
import { currencyOptions, formatMoney, type Currency } from '@/domain/money';
import type { CostEntry } from '@/domain/costs/types';
import { CostForm } from './form';
import { CostDetailPanel } from './detail';
import { SupplierManager } from './suppliers';
import { ProfitReport } from './report';
import { Pages, categoryLabel, methodLabel } from './shared';
interface Ledger {
  rows: (CostEntry & {
    method: string;
  })[];
  total: number;
  totals: {
    currency: Currency;
    amount: number;
    paid: number;
    unallocated: number;
  }[];
}
function CostLedger() {
  const { t: tr, locale } = useAppLocale();
  const [period, setPeriod] = useState(billingToday().slice(0, 7)),
    [currency, setCurrency] = useState('all'),
    [state, setState] = useState('posted'),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState('');
  const params = new URLSearchParams({
    period,
    state,
    q,
    page: String(page),
    ...(currency === 'all' ? {} : { currency }),
  });
  const { data, error, refresh } = useBillingResource<Ledger>(
    '/api/costs?' + params,
  );
  return (
    <>
      <div className="billing-toolbar">
        <label>
          {tr('원가 귀속월')}{' '}
          <input
            aria-label={tr('원가 귀속월')}
            type="month"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <Choice
          label={tr('원가 통화 필터')}
          value={currency}
          onChange={(v) => {
            setCurrency(v);
            setPage(0);
          }}
          items={[{ value: 'all', label: tr('전체 통화') }, ...currencyOptions]}
        />
        <Choice
          label={tr('원가 상태 필터')}
          value={state}
          onChange={(v) => {
            setState(v);
            setPage(0);
          }}
          items={[
            { value: 'posted', label: tr('유효 원가') },
            { value: 'unpaid', label: tr('미지급 원가') },
            { value: 'unallocated', label: tr('미배부 원가') },
            { value: 'void', label: tr('취소 원가') },
            { value: 'all', label: tr('전체 이력') },
          ]}
        />
        <input
          aria-label={tr('원가 검색')}
          placeholder={tr('공급처 · 항편 · 청구서 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <button className="btn primary" onClick={() => setCreating(true)}>
          {tr('원가 등록')}
        </button>
        <button className="btn secondary" onClick={() => void refresh()}>
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      <p className="billing-hint">
        {tr(
          '선택한 귀속월·검색 조건의 전체 전표 합계입니다. 취소 전표는 금액에서 제외합니다. 통화별로 각각 관리합니다.',
        )}
      </p>
      {!data && !error && <p>{tr('원가를 불러오는 중…')}</p>}
      <div className="cost-summary">
        {data?.totals.map((t) => (
          <div key={t.currency}>
            <small>
              {t.currency}
              {tr('· 원가 합계')}
            </small>
            <strong>{formatMoney(t.amount, t.currency, locale)}</strong>
            <small>
              {tr('미지급')}
              {formatMoney(t.amount - t.paid, t.currency, locale)}
            </small>
            <small>
              {tr('미배부')}
              {formatMoney(t.unallocated, t.currency, locale)}
            </small>
          </div>
        ))}
      </div>
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('공급처 / 청구서')}</th>
              <th>{tr('항편 / 구분')}</th>
              <th>{tr('원가')}</th>
              <th>{tr('미지급')}</th>
              <th>{tr('기한 / 상태')}</th>
              <th>{tr('배부')}</th>
              <th>{tr('내역')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((c) => (
              <tr key={c.id}>
                <th>
                  {c.supplierName}
                  <small>
                    {c.documentNo} / {c.lineNumber}
                  </small>
                </th>
                <td>
                  {c.flightCode}
                  <small>{tr(categoryLabel(c.category))}</small>
                </td>
                <td>
                  {formatMoney(c.amount, c.currency, locale)}
                  <small>{c.currency}</small>
                </td>
                <td>
                  {formatMoney(
                    c.status === 'void' ? 0 : c.amount - c.paid,
                    c.currency,
                    locale,
                  )}
                </td>
                <td>
                  {c.dueDate}
                  <small>
                    {c.status === 'void'
                      ? tr('취소')
                      : c.paid === c.amount
                        ? tr('지급 완료')
                        : c.dueDate < billingToday()
                          ? tr('기한 경과')
                          : c.paid
                            ? tr('부분 지급')
                            : tr('미지급')}
                  </small>
                </td>
                <td>{tr(methodLabel(c.method))}</td>
                <td>
                  <button
                    className="btn secondary"
                    onClick={() => setSelected(c.id)}
                  >
                    {tr('상세')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && !data.rows.length && (
        <p className="empty-small">
          {tr(
            '선택 조건의 원가가 없습니다. 공급처를 추가하고 항편 원가를 등록하세요.',
          )}
        </p>
      )}
      <Pages page={page} total={data?.total || 0} onChange={setPage} />
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('항편 원가 등록')}</DialogTitle>
          <DialogDescription>
            {tr(
              '공급처 청구서를 기준으로 비용을 입력하고 화주별 배부를 확인하세요.',
            )}
          </DialogDescription>
          {creating && (
            <CostForm
              onDone={(id) => {
                setCreating(false);
                setSelected(id);
                void refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected('');
        }}
      >
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('원가 · 배부 · 지급 내역')}</DialogTitle>
          <DialogDescription>
            {tr('배부 이력과 지급 잔액을 확인합니다.')}
          </DialogDescription>
          {selected && (
            <CostDetailPanel
              key={selected}
              id={selected}
              onUpdated={() => void refresh()}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
export function CostBoard() {
  const { t: tr } = useAppLocale();
  return (
    <section className="billing-page cost-board">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('원가 · 항편 손익')}</p>
          <h1>{tr('원가 · 항편 손익')}</h1>
          <p>
            {tr(
              '항공·콘솔·통관·배송 비용을 모으고 화주별 운송 손익을 확인하세요.',
            )}
          </p>
        </div>
        <Link className="btn secondary" href="/admin?view=finance">
          {tr('매출·매입 통계')}
        </Link>
      </div>
      <Tabs defaultValue="ledger">
        <TabsList>
          <TabsTrigger value="ledger">{tr('원가 장부')}</TabsTrigger>
          <TabsTrigger value="profit">{tr('항편·화주 손익')}</TabsTrigger>
          <TabsTrigger value="suppliers">{tr('공급처 관리')}</TabsTrigger>
        </TabsList>
        <TabsContent value="ledger">
          <CostLedger />
        </TabsContent>
        <TabsContent value="profit">
          <ProfitReport />
        </TabsContent>
        <TabsContent value="suppliers">
          <SupplierManager />
        </TabsContent>
      </Tabs>
    </section>
  );
}
