'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Pages } from '@/features/costs/shared';
import {
  Search,
  Download,
  Plus,
  ArrowUpRight,
  MapPin,
  Package,
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Choice, Empty, Feedback } from '@/components/shared/controls';
import { StatusBadge } from './status-badge';
import {
  csvCell,
  deadlineLabel,
  formatTime,
  isLate,
  statusLabels,
} from '@/domain/orders';
import type { Order, Hub, Role } from '@/domain/types';
import { majorAmount } from '@/domain/money';
export function OrderList({
  hubs,
  role,
  onOpen,
  onCreate,
  onClaim,
  flightId = '',
  partnerId = '',
}: {
  orders: Order[];
  hubs: Hub[];
  role: Role;
  onOpen: (id: string) => void;
  onCreate: () => void;
  onClaim: (order: Order) => void;
  flightId?: string;
  partnerId?: string;
}) {
  const { t: tr, locale } = useAppLocale();
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('all'),
    [hub, setHub] = useState('all'),
    [page, setPage] = useState(0);
  const { data, error, loading } = useLiveResource<{
    rows: Order[];
    total: number;
  }>(
    `/api/orders?${new URLSearchParams({ q: search, status, hubId: hub, flightId, page: String(page), viewRole: role, partnerId })}`,
  );
  const filtered = data?.rows || [];
  function download() {
    const rows = [
      [
        tr('오더번호'),
        tr('업체'),
        tr('고객'),
        tr('입고지'),
        tr('박스'),
        tr('중량(kg)'),
        tr('상태'),
        tr('입고마감(UTC)'),
        tr('운송비'),
        tr('통화'),
      ],
      ...filtered.map((o) => [
        o.reference,
        o.merchantName,
        o.customerName,
        hubs.find((h) => h.id === o.hubId)?.name,
        o.boxes,
        o.weight,
        statusLabels[o.status],
        o.deadline,
        majorAmount(o.fee, o.currency),
        o.currency,
      ]),
    ];
    const blob = new Blob(
      ['﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')],
      { type: 'text/csv;charset=utf-8;' },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = tr('특송오더_{0}.csv', {
      '0': new Date().toISOString().slice(0, 10),
    });
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('오더 관리')}</p>
          <h1>{role === 'driver' ? tr('운송 오더') : tr('오더 관리')}</h1>
          <p>
            {role === 'driver'
              ? tr('지정 입고지의 오더를 배차받고 나의 운송을 관리하세요.')
              : tr('고객, 물량, 패킹 자료와 진행 상태를 한곳에서 관리하세요.')}
          </p>
        </div>
        <div className="button-row">
          <button
            className="btn"
            onClick={download}
            disabled={loading || !filtered.length}
          >
            <Download size={16} />
            <span className="hide-mobile">{tr('현재 페이지 CSV')}</span>
          </button>
          {role !== 'driver' && (
            <button className="btn primary" onClick={onCreate}>
              <Plus size={17} />
              {tr('오더 접수')}
            </button>
          )}
        </div>
      </div>
      <section className="panel">
        <Feedback error={error} />
        <div className="list-toolbar">
          <div className="searchbox">
            <Search size={17} />
            <input
              aria-label={tr('오더 검색')}
              placeholder={tr('오더번호, 업체, 고객, 품목 검색')}
              value={search}
              onChange={(e) => {
                setPage(0);
                setSearch(e.target.value);
              }}
            />
          </div>
          <Choice
            label={tr('입고지 필터')}
            value={hub}
            onChange={(v) => {
              setPage(0);
              setHub(v);
            }}
            items={[
              { value: 'all', label: tr('전체 입고지') },
              ...hubs.map((h) => ({ value: h.id, label: h.name })),
            ]}
          />
        </div>
        <Tabs
          value={status}
          onValueChange={(v) => {
            setPage(0);
            setStatus(String(v));
          }}
        >
          <TabsList className="status-tabs">
            {[
              ['all', tr('전체')],
              ['pending', tr('배차 대기')],
              ['assigned', tr('배차 완료')],
              ['picked_up', tr('운송 중')],
              ['arrived', tr('입고 대기')],
              ['received', tr('입고 완료')],
              ['attention', tr('확인 필요')],
              ['cancelled', tr('취소')],
            ].map(([v, l]) => (
              <TabsTrigger key={v} value={v}>
                {l}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Pages page={page} total={data?.total || 0} onChange={setPage} />
        {filtered.length ? (
          <>
            <div className="desktop-table">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr('오더 · 업체')}</TableHead>
                    <TableHead>{tr('입고지')}</TableHead>
                    <TableHead>{tr('물량')}</TableHead>
                    <TableHead>{tr('진행 상태')}</TableHead>
                    <TableHead>{tr('입고 마감')}</TableHead>
                    <TableHead>
                      <span className="sr-only">{tr('오더 열기')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell>
                        <button
                          className="table-order"
                          onClick={() =>
                            o.qrToken ? onOpen(o.id) : onClaim(o)
                          }
                        >
                          <strong>{o.merchantName}</strong>
                          <span>
                            {o.reference} · {o.customerName}
                          </span>
                        </button>
                      </TableCell>
                      <TableCell>
                        <strong>
                          {hubs.find((h) => h.id === o.hubId)?.name}
                        </strong>
                        <small className="block muted">{o.items}</small>
                        {o.flight && (
                          <small className="block accent-text">
                            {o.flight.code} · {o.flight.origin} →{' '}
                            {o.flight.destination}
                          </small>
                        )}
                      </TableCell>
                      <TableCell>
                        <strong>
                          {o.boxes}
                          {tr('박스')}
                        </strong>
                        <small className="block muted">{o.weight}kg</small>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={o.status} />
                      </TableCell>
                      <TableCell>
                        <span className={isLate(o) ? 'late' : ''}>
                          {formatTime(
                            o.deadline,
                            hubs.find((h) => h.id === o.hubId)?.timezone,
                            locale,
                          )}
                        </span>
                        <small className="block muted">
                          {tr(deadlineLabel(o.deadline))}
                        </small>
                      </TableCell>
                      <TableCell>
                        <button
                          className="btn small"
                          onClick={() =>
                            o.status === 'pending' && role === 'driver'
                              ? onClaim(o)
                              : onOpen(o.id)
                          }
                        >
                          {o.status === 'pending' && role === 'driver' ? (
                            tr('배차받기')
                          ) : (
                            <ArrowUpRight size={16} />
                          )}
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="mobile-orders">
              {filtered.map((o) => (
                <article className="mobile-order" key={o.id}>
                  <div className="flex justify-between gap-2">
                    <strong>{o.merchantName}</strong>
                    <StatusBadge status={o.status} />
                  </div>
                  <p>
                    {o.reference} · {o.items}
                  </p>
                  {o.flight && (
                    <p className="accent-text">
                      {o.flight.code} · {o.flight.origin} →{' '}
                      {o.flight.destination}
                    </p>
                  )}
                  <div>
                    <MapPin size={14} />
                    {hubs.find((h) => h.id === o.hubId)?.name}
                  </div>
                  <div>
                    <Package size={14} />
                    {o.boxes}
                    {tr('박스 ·')}
                    {o.weight}kg{' '}
                    <span className={isLate(o) ? 'late' : 'muted'}>
                      {tr(deadlineLabel(o.deadline))}
                    </span>
                  </div>
                  <button
                    className="btn w-full"
                    onClick={() =>
                      o.status === 'pending' && role === 'driver'
                        ? onClaim(o)
                        : onOpen(o.id)
                    }
                  >
                    {o.status === 'pending' && role === 'driver'
                      ? tr('이 오더 배차받기')
                      : tr('오더 상세보기')}
                    <ArrowUpRight size={15} />
                  </button>
                </article>
              ))}
            </div>
          </>
        ) : (
          <Empty
            title={tr('표시할 오더가 없습니다')}
            description={tr('검색 조건을 바꾸거나 새 오더를 접수하세요.')}
          />
        )}
        <div className="table-foot">
          {tr('검색 결과')}
          {filtered.length}
          {tr('건 ·')} {filtered.reduce((n, o) => n + o.boxes, 0)}
          {tr('박스')}
          <span>{tr('입고 마감은 각 입고지 현지 시간')}</span>
        </div>
      </section>
    </>
  );
}
