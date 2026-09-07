'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { claimKinds, claimStatuses, type ShipmentClaim } from '@/domain/claims';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Choice, Feedback } from '@/components/shared/controls';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Pages } from '@/features/costs/shared';
import { formatTime } from '@/domain/orders';
import { ClaimForm } from './create';
import { ClaimPanel } from './detail';
export function ClaimsBoard({
  admin,
  admins,
}: {
  admin: boolean;
  admins: {
    id: string;
    name: string;
  }[];
}) {
  const { t: tr, locale } = useAppLocale();
  const [status, setStatus] = useState('active'),
    [kind, setKind] = useState('all'),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState('');
  const { data, error, refresh } = useBillingResource<{
    rows: ShipmentClaim[];
    total: number;
  }>(
    '/api/claims?' +
      new URLSearchParams({ status, kind, q, page: String(page) }),
  );
  return (
    <section className="billing-page">
      <div className="page-heading">
        <h1>{tr('반송 · 파손 · 분실 클레임')}</h1>
        <button className="btn primary" onClick={() => setCreating(true)}>
          {tr('클레임 접수')}
        </button>
      </div>
      <p>
        {tr(
          '대상 박스, 증빙, 담당자, 처리 기한과 재배송·보상 기록을 함께 관리합니다.',
        )}
      </p>
      <div className="billing-toolbar">
        <input
          aria-label={tr('클레임 검색')}
          placeholder={tr('오더번호 · 내용 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <Choice
          label={tr('상태')}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
          items={[
            { value: 'active', label: tr('진행 중') },
            { value: 'all', label: tr('전체') },
            ...claimStatuses,
          ]}
        />
        <Choice
          label={tr('유형')}
          value={kind}
          onChange={(v) => {
            setKind(v);
            setPage(0);
          }}
          items={[{ value: 'all', label: tr('전체 유형') }, ...claimKinds]}
        />
      </div>
      <Feedback error={tr(error)} />
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('오더 / 유형')}</th>
              <th>{tr('상태')}</th>
              <th>{tr('처리 기한')}</th>
              <th>{tr('상세')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((c) => (
              <tr key={c.id}>
                <th>
                  {c.reference}
                  <small>
                    {tr(claimKinds.find((k) => k.value === c.kind)?.label)}
                  </small>
                </th>
                <td>
                  {tr(claimStatuses.find((s) => s.value === c.status)?.label)}
                </td>
                <td>
                  {formatTime(c.dueAt, undefined, locale)}
                  {['open', 'investigating'].includes(c.status) &&
                    c.dueAt < new Date().toISOString() && (
                      <small className="cost-negative">{tr('기한 경과')}</small>
                    )}
                </td>
                <td>
                  <button
                    className="btn secondary"
                    onClick={() => setSelected(c.id)}
                  >
                    {tr('상세 · 처리')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && !data.rows.length && (
        <p>{tr('해당 조건의 클레임이 없습니다.')}</p>
      )}
      <Pages page={page} total={data?.total || 0} onChange={setPage} />
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('클레임 접수')}</DialogTitle>
          <DialogDescription>
            {tr('발생 건과 해당 박스를 선택하세요.')}
          </DialogDescription>
          {creating && (
            <ClaimForm
              onCreated={(id) => {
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
        onOpenChange={(v) => {
          if (!v) setSelected('');
        }}
      >
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('클레임 처리')}</DialogTitle>
          <DialogDescription>
            {tr('진행 상황과 증빙·처리 기록을 확인하세요.')}
          </DialogDescription>
          {selected && (
            <ClaimPanel
              key={selected}
              id={selected}
              admin={admin}
              admins={admins}
              onUpdated={() => void refresh()}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
