'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { Consol } from '@/domain/consols/types';
import { consolStatuses } from '@/domain/consols/types';
import { Pages } from '@/features/costs/shared';
import { ConsolForm } from './create';
import { ConsolPanel } from './detail';
import { MoveForm } from './move-form';
import { MoveHistory } from './history';
export function ConsolBoard({ onUpdated }: { onUpdated: () => void }) {
  const { t: tr } = useAppLocale();
  const [q, setQ] = useState(''),
    [status, setStatus] = useState('all'),
    [page, setPage] = useState(0),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState(''),
    [moving, setMoving] = useState<{
      flightId: string;
      orderIds: string[];
    } | null>(null),
    [historyVersion, setHistoryVersion] = useState(0),
    [success, setSuccess] = useState('');
  const { data, error, refresh } = useBillingResource<{
    rows: (Consol & {
      flightCode: string;
      orderCount: number;
      boxes: number;
    })[];
    total: number;
  }>('/api/consols?' + new URLSearchParams({ q, status, page: String(page) }));
  const changed = () => {
    void refresh();
    onUpdated();
  };
  return (
    <section className="billing-page consol-board">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('콘솔 편성 · 항편 이월')}</p>
          <h1>{tr('콘솔 편성 · 항편 이월')}</h1>
          <p>
            {tr(
              '하우스를 묶어 탑재를 확인하고 미탑재 화물을 다음 항편으로 연결하세요.',
            )}
          </p>
        </div>
        <div className="billing-toolbar">
          <button
            className="btn secondary"
            onClick={() => setMoving({ flightId: '', orderIds: [] })}
          >
            {tr('항편 이월')}
          </button>
          <button className="btn primary" onClick={() => setCreating(true)}>
            {tr('콘솔 추가')}
          </button>
        </div>
      </div>
      <Feedback success={tr(success)} />
      <Tabs defaultValue="consols">
        <TabsList>
          <TabsTrigger value="consols">{tr('콘솔 편성')}</TabsTrigger>
          <TabsTrigger value="history">{tr('이월 이력')}</TabsTrigger>
        </TabsList>
        <TabsContent value="consols">
          <div className="billing-toolbar">
            <input
              aria-label={tr('콘솔 검색')}
              placeholder={tr('콘솔 번호 · 항편 · 업체 검색')}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
            <Choice
              label={tr('콘솔 상태')}
              value={status}
              items={[
                { value: 'all', label: tr('전체 상태') },
                ...consolStatuses,
              ]}
              onChange={(v) => {
                setStatus(v);
                setPage(0);
              }}
            />
            <button className="btn secondary" onClick={() => void refresh()}>
              {tr('새로고침')}
            </button>
          </div>
          <Feedback error={tr(error)} />
          {!data && !error && <p>{tr('콘솔을 불러오는 중…')}</p>}
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th>{tr('콘솔 / 담당 업체')}</th>
                  <th>{tr('항편')}</th>
                  <th>{tr('상태')}</th>
                  <th>{tr('하우스 / 박스')}</th>
                  <th>{tr('관리')}</th>
                </tr>
              </thead>
              <tbody>
                {data?.rows.map((c) => (
                  <tr key={c.id}>
                    <th>
                      {c.number}
                      <small>{c.provider}</small>
                    </th>
                    <td>{c.flightCode}</td>
                    <td>
                      {tr(
                        consolStatuses.find((s) => s.value === c.status)?.label,
                      )}
                    </td>
                    <td>
                      {c.orderCount}
                      {tr('건 /')}
                      {c.boxes}
                      {tr('박스')}
                    </td>
                    <td>
                      <button
                        className="btn secondary"
                        onClick={() => setSelected(c.id)}
                      >
                        {tr('편성 관리')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && !data.rows.length && (
            <p className="empty-small">
              {tr('콘솔을 추가한 뒤 같은 항편의 하우스를 편성하세요.')}
            </p>
          )}
          <Pages page={page} total={data?.total || 0} onChange={setPage} />
        </TabsContent>
        <TabsContent value="history">
          <MoveHistory key={historyVersion} />
        </TabsContent>
      </Tabs>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('콘솔 추가')}</DialogTitle>
          <DialogDescription>
            {tr(
              '항편과 콘솔사를 지정한 뒤 하우스를 추가합니다. 한 콘솔에 최대 100건을 편성합니다.',
            )}
          </DialogDescription>
          {creating && (
            <ConsolForm
              onDone={(id) => {
                setCreating(false);
                setSelected(id);
                changed();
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
          <DialogTitle>{tr('콘솔 편성 관리')}</DialogTitle>
          <DialogDescription>
            {tr('하우스·편성 확정·탑재·패킹을 함께 확인하세요.')}
          </DialogDescription>
          {selected && (
            <ConsolPanel
              key={selected}
              id={selected}
              onUpdated={changed}
              onMove={(flightId, orderIds) => {
                setSelected('');
                setMoving({ flightId, orderIds });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!moving}
        onOpenChange={(v) => {
          if (!v) setMoving(null);
        }}
      >
        <DialogContent className="cost-dialog">
          <DialogTitle>{tr('미탑재 화물 항편 이월')}</DialogTitle>
          <DialogDescription>
            {tr('새 항편과 이월할 하우스를 선택하고 변경 내용을 확인하세요.')}
          </DialogDescription>
          {moving && (
            <MoveForm
              initialFlightId={moving.flightId}
              initialOrders={moving.orderIds}
              onDone={() => {
                setMoving(null);
                setHistoryVersion((v) => v + 1);
                setSuccess(
                  '항편 이월을 완료했습니다. 새 항편에서 콘솔을 편성하고 이월 이력을 확인하세요.',
                );
                changed();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
