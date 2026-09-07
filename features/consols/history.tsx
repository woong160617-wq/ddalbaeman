'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback } from '@/components/shared/controls';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { formatTime } from '@/domain/orders';
import type { RouteHistory } from '@/domain/consols/types';
import { Pages } from '@/features/costs/shared';
import { downloadCsv } from '@/features/settlement/export';
export function OrderRouteHistory({ orderId }: { orderId: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error } = useBillingResource<{
    rows: RouteHistory[];
  }>('/api/orders/' + orderId + '/route-history');
  if (!data?.rows.length && !error) return null;
  return (
    <section className="cost-section">
      <h3>{tr('항편 이월 이력')}</h3>
      <Feedback error={tr(error)} />
      {data?.rows.map((r) => (
        <p key={r.id}>
          {r.sourceCode} → {r.targetCode} ·{' '}
          {formatTime(r.createdAt, undefined, locale)}
          <br />
          {r.reason} · {r.actorName}
        </p>
      ))}
    </section>
  );
}
function HistoryDetail({ id }: { id: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error } = useBillingResource<{
    change: {
      sourceCode: string;
      targetCode: string;
      reason: string;
      actorName: string;
      createdAt: string;
    };
    items: {
      reference: string;
      oldDeadline: string;
      newDeadline: string;
      sourceConsol: string;
      sourceMaster: string;
      targetMaster: string;
    }[];
  }>('/api/rollovers/' + id);
  return (
    <>
      <Feedback error={tr(error)} />
      {data && (
        <>
          <p>
            {data.change.sourceCode} → {data.change.targetCode} ·{' '}
            {data.change.actorName} ·{' '}
            {formatTime(data.change.createdAt, undefined, locale)}
          </p>
          <p>{data.change.reason}</p>
          <button
            className="btn secondary"
            onClick={() =>
              downloadCsv(tr('항편이월_') + id + '.csv', [
                [
                  tr('원항편'),
                  tr('새항편'),
                  tr('이월 사유'),
                  tr('처리자'),
                  tr('처리시각'),
                  tr('하우스'),
                  tr('이전마감'),
                  tr('새마감'),
                  tr('이전콘솔'),
                  tr('이전마스터'),
                  tr('이월시 새마스터'),
                ],
                ...data.items.map((i) => [
                  data.change.sourceCode,
                  data.change.targetCode,
                  data.change.reason,
                  data.change.actorName,
                  data.change.createdAt,
                  i.reference,
                  i.oldDeadline,
                  i.newDeadline,
                  i.sourceConsol,
                  i.sourceMaster,
                  i.targetMaster,
                ]),
              ])
            }
          >
            {tr('이월 내역 CSV')}
          </button>
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th>{tr('하우스')}</th>
                  <th>{tr('이전 콘솔')}</th>
                  <th>{tr('이전 마감')}</th>
                  <th>{tr('새 마감')}</th>
                  <th>{tr('마스터 변경')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.reference}>
                    <td>{i.reference}</td>
                    <td>{i.sourceConsol || tr('미편성')}</td>
                    <td>{formatTime(i.oldDeadline, undefined, locale)}</td>
                    <td>{formatTime(i.newDeadline, undefined, locale)}</td>
                    <td>
                      {i.sourceMaster || tr('미등록')} →{' '}
                      {i.targetMaster || tr('미등록')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
export function MoveHistory() {
  const { t: tr, locale } = useAppLocale();
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState('');
  const { data, error } = useBillingResource<{
    rows: (RouteHistory & {
      orderCount: number;
    })[];
    total: number;
  }>('/api/rollovers?page=' + page);
  return (
    <>
      <Feedback error={tr(error)} />
      {!data && !error && <p>{tr('이월 이력을 불러오는 중…')}</p>}
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('원항편 → 새 항편')}</th>
              <th>{tr('하우스')}</th>
              <th>{tr('사유')}</th>
              <th>{tr('처리자 / 시각')}</th>
              <th>{tr('내역')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.id}>
                <th>
                  {r.sourceCode} → {r.targetCode}
                </th>
                <td>
                  {r.orderCount}
                  {tr('건')}
                </td>
                <td>{r.reason}</td>
                <td>
                  {r.actorName}
                  <small>{formatTime(r.createdAt, undefined, locale)}</small>
                </td>
                <td>
                  <button
                    className="btn secondary"
                    onClick={() => setSelected(r.id)}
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
        <p className="empty-small">{tr('아직 이월 이력이 없습니다.')}</p>
      )}
      <Pages page={page} total={data?.total || 0} onChange={setPage} />
      <Dialog
        open={!!selected}
        onOpenChange={(v) => {
          if (!v) setSelected('');
        }}
      >
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('항편 이월 내역')}</DialogTitle>
          <DialogDescription>
            {tr('이월 당시 항편·마스터·마감시간을 보관한 기록입니다.')}
          </DialogDescription>
          {selected && <HistoryDetail id={selected} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
