'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { formatMoney, majorAmount } from '@/domain/money';
import { formatTime } from '@/domain/orders';
import type { CostDetail as Detail } from '@/domain/costs/types';
import { downloadCsv } from '@/features/settlement/export';
import { AllocationTable, categoryLabel, methodLabel } from './shared';
import { CostPayment, CostReallocation, CostVoid } from './actions';
export function exportCost(d: Detail) {
  const c = d.cost;
  downloadCsv('원가배부_' + c.documentNo + '_' + c.lineNumber + '.csv', [
    [
      '공급처',
      '청구서',
      '항목번호',
      '항편',
      '원가구분',
      '귀속월',
      '기한',
      '상태',
      '통화',
      '원가',
      '지급',
      '잔액',
      '배부이력ID',
      '현재배부여부',
      '배부방식',
      '배부일',
      '화주',
      '오더',
      '배부기준',
      '배부금액',
    ],
    ...d.allocations.map((a) => [
      c.supplierName,
      c.documentNo,
      c.lineNumber,
      c.flightCode,
      categoryLabel(c.category),
      c.period,
      c.dueDate,
      c.status,
      c.currency,
      majorAmount(c.amount, c.currency),
      majorAmount(c.paid, c.currency),
      c.status === 'void' ? 0 : majorAmount(c.amount - c.paid, c.currency),
      d.run.id,
      d.run.id === c.allocationId ? '현재' : '과거',
      methodLabel(d.run.method),
      d.run.createdAt,
      a.merchantName,
      a.reference,
      a.basis,
      majorAmount(a.amount, c.currency),
    ]),
    [],
    ['지급 거래번호', '금액', '통화', '확인자', '확인일', '메모'],
    ...d.payments.map((p) => [
      p.reference,
      majorAmount(p.amount, c.currency),
      c.currency,
      p.actorName,
      p.createdAt,
      p.memo,
    ]),
  ]);
}
export function CostDocument({ data }: { data: Detail }) {
  const { t: tr, locale } = useAppLocale();
  const { cost: c, run } = data;
  return (
    <>
      <div className="cost-summary">
        <div>
          <small>
            {tr('원가 ·')}
            {c.currency}
          </small>
          <strong>{formatMoney(c.amount, c.currency, locale)}</strong>
        </div>
        <div>
          <small>{tr('지급 확인')}</small>
          <strong>{formatMoney(c.paid, c.currency, locale)}</strong>
        </div>
        <div>
          <small>{tr('미지급금')}</small>
          <strong>
            {formatMoney(
              c.status === 'void' ? 0 : c.amount - c.paid,
              c.currency,
              locale,
            )}
          </strong>
        </div>
      </div>
      <p>
        {c.supplierName} · {c.flightCode} · {tr(categoryLabel(c.category))} ·{' '}
        {c.status === 'void' ? tr('취소됨') : tr('확정 원가')}
      </p>
      <p>
        {tr('청구서')}
        {c.documentNo} / {c.lineNumber}
        {tr('· 귀속월')}
        {c.period}
        {tr('· 지급 기한')} {c.dueDate}
      </p>
      <p>{c.note}</p>
      <h3>
        {run.id === c.allocationId ? tr('현재 배부') : tr('과거 배부 이력')} ·{' '}
        {tr(methodLabel(run.method))}
      </h3>
      <p>
        {formatTime(run.createdAt, undefined, locale)} · {run.actorName} ·{' '}
        {run.reason}
      </p>
      {run.id !== c.allocationId && (
        <p className="cost-warning">
          {tr(
            '과거 배부 내역입니다. 현재 손익 집계에는 최신 배부만 반영됩니다.',
          )}
        </p>
      )}
      <AllocationTable
        rows={data.allocations}
        currency={c.currency}
        method={run.method}
      />
      <section className="cost-section">
        <h3>{tr('지급 확인 이력')}</h3>
        {!data.payments.length && <p>{tr('지급 기록이 없습니다.')}</p>}
        {data.payments.map((p) => (
          <p key={p.id}>
            {formatMoney(p.amount, c.currency, locale)} · {p.reference} ·{' '}
            {p.actorName} · {formatTime(p.createdAt, undefined, locale)}
            <br />
            {p.memo}
          </p>
        ))}
      </section>
    </>
  );
}
export function CostDetailPanel({
  id,
  onUpdated,
}: {
  id: string;
  onUpdated: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [runId, setRunId] = useState(''),
    [action, setAction] = useState('');
  const { data, error, refresh } = useBillingResource<Detail>(
    '/api/costs/' + id + (runId ? '?runId=' + runId : ''),
  );
  const done = () => {
    setAction('');
    setRunId('');
    void refresh();
    onUpdated();
  };
  return (
    <>
      <Feedback error={tr(error)} />
      {!data && !error && <p>{tr('원가 내역을 불러오는 중…')}</p>}
      {data && (
        <>
          <div className="billing-toolbar">
            <button className="btn secondary" onClick={() => exportCost(data)}>
              {tr('배부·지급 CSV')}
            </button>
            <a
              className="btn secondary"
              target="_blank"
              rel="noreferrer"
              href={'/costs/' + id + '/print?runId=' + data.run.id}
            >
              {tr('인쇄 / PDF')}
            </a>
            <button
              className="btn secondary"
              onClick={() => {
                setAction('');
                void refresh();
              }}
            >
              {tr('새로고침')}
            </button>
          </div>
          <Choice
            label={tr('배부 이력')}
            value={data.run.id}
            onChange={(v) => {
              setRunId(v);
              setAction('');
            }}
            items={data.runs.map((r) => ({
              value: r.id,
              label:
                (r.id === data.cost.allocationId
                  ? tr('현재 · ')
                  : tr('과거 · ')) +
                formatTime(r.createdAt, undefined, locale) +
                ' · ' +
                methodLabel(r.method),
            }))}
          />
          <CostDocument data={data} />
          {data.cost.status === 'posted' &&
            data.run.id === data.cost.allocationId && (
              <>
                <div className="billing-toolbar">
                  {data.cost.paid < data.cost.amount && (
                    <button
                      className="btn primary"
                      onClick={() => setAction(action === 'pay' ? '' : 'pay')}
                    >
                      {tr('지급 확인')}
                    </button>
                  )}
                  <button
                    className="btn secondary"
                    onClick={() =>
                      setAction(action === 'allocate' ? '' : 'allocate')
                    }
                  >
                    {tr('배부 변경')}
                  </button>
                  {!data.cost.paid && (
                    <button
                      className="btn secondary"
                      onClick={() => setAction(action === 'void' ? '' : 'void')}
                    >
                      {tr('원가 취소')}
                    </button>
                  )}
                </div>
                {action === 'pay' && (
                  <CostPayment
                    key={data.cost.revision}
                    cost={data.cost}
                    onDone={done}
                  />
                )}{' '}
                {action === 'allocate' && (
                  <CostReallocation
                    key={data.cost.revision}
                    cost={data.cost}
                    onDone={done}
                  />
                )}{' '}
                {action === 'void' && (
                  <CostVoid
                    key={data.cost.revision}
                    cost={data.cost}
                    onDone={done}
                  />
                )}
              </>
            )}
          <details className="cost-section">
            <summary>
              {tr('변경 이력 ·')}
              {data.events.length}
              {tr('건')}
            </summary>
            {data.events.map((e) => (
              <p key={e.id}>
                {formatTime(e.createdAt, undefined, locale)} · {e.actorName} ·{' '}
                {e.action}
                <br />
                {e.detail}
              </p>
            ))}
          </details>
        </>
      )}
    </>
  );
}
