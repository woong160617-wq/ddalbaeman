'use client';
import { useAppLocale } from '@/features/i18n/provider';
import {
  Package,
  Clock3,
  Truck,
  CheckCheck,
  ArrowUpRight,
  ArrowRight,
  MapPin,
  Plus,
  ScanLine,
  RefreshCw,
} from 'lucide-react';
import type { Hub, Order, Role, Partner } from '@/domain/types';
import { isLate, deadlineLabel, formatTime } from '@/domain/orders';
import { StatusBadge } from '@/features/orders/status-badge';
import { Empty } from '@/components/shared/controls';
import { mapLink } from '@/domain/maps';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Feedback } from '@/components/shared/controls';
export function Overview({
  orders,
  hubs,
  role,
  onOpen,
  onNavigate,
  onCreate,
  partner,
}: {
  orders: Order[];
  hubs: Hub[];
  role: Role;
  onOpen: (id: string) => void;
  onNavigate: (view: string) => void;
  onCreate: () => void;
  partner?: Partner;
}) {
  const { t: tr, locale } = useAppLocale();
  const { data: totals, error } = useLiveResource<{
    total: number;
    attention: number;
    boxes: number;
    pending: number;
    transit: number;
    received: number;
  }>(
    `/api/orders/summary?${new URLSearchParams({ viewRole: role, partnerId: partner?.id || '' })}`,
  );
  const stats = [
    {
      label: tr('전체 오더'),
      value: totals?.total ?? '…',
      icon: Package,
      sub: tr('총 {0}박스', {
        '0': totals?.boxes ?? '…',
      }),
    },
    {
      label: tr('배차 대기'),
      value: totals?.pending ?? '…',
      icon: Clock3,
      sub: tr('기사 연결을 기다려요'),
    },
    {
      label: tr('운송 · 입고 대기'),
      value: totals?.transit ?? '…',
      icon: Truck,
      sub: tr('지정 입고지로 이동 중'),
    },
    {
      label: tr('입고 완료'),
      value: totals?.received ?? '…',
      icon: CheckCheck,
      sub: tr('모든 박스 검수 완료'),
    },
  ];
  const urgent = orders
    .filter((o) => !['received', 'cancelled'].includes(o.status))
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 5);
  const issues =
    totals?.attention ??
    orders.filter((o) => o.status === 'issue' || isLate(o)).length;
  const selectedHub =
    hubs.find((h) => h.id === partner?.hubId) || hubs.find((h) => h.active);
  return (
    <>
      <Feedback error={error} />
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {role === 'driver'
              ? tr('기사 업무')
              : role === 'merchant'
                ? tr('화주 업무')
                : tr('운영 현황')}
          </p>
          <h1>
            {role === 'driver'
              ? tr('오늘의 운송을 시작하세요.')
              : role === 'merchant'
                ? tr('출고 준비, 여기서 끝.')
                : tr('특송의 모든 흐름, 한눈에.')}
          </h1>
          <p>
            {role === 'driver'
              ? tr('가능한 시간에 배차받고, 정해진 입고지로 운송하세요.')
              : tr('접수부터 입고까지, 진행 중인 오더를 확인하세요.')}
          </p>
        </div>
        <button
          className="btn primary"
          onClick={role === 'driver' ? () => onNavigate('scan') : onCreate}
        >
          {role === 'driver' ? <ScanLine size={18} /> : <Plus size={18} />}{' '}
          {role === 'driver' ? tr('QR 인수 스캔') : tr('오더 접수')}
        </button>
      </div>
      {issues > 0 && (
        <button
          className="notice warning w-full text-left"
          onClick={() => onNavigate('orders')}
        >
          <Clock3 size={17} />
          <span>
            {tr('마감이 지났거나 확인이 필요한 오더: {0}건', {
              '0': issues,
            })}
          </span>
          <ArrowRight size={16} className="ml-auto" />
        </button>
      )}
      <div className="stats-grid">
        {stats.map((s) => (
          <button
            className="stat-card text-left"
            key={s.label}
            onClick={() => onNavigate('orders')}
          >
            <div>
              <span>{tr(s.label)}</span>
              <s.icon size={21} />
            </div>
            <strong>
              {s.value.toString().padStart(2, '0')}
              <small>{tr('건')}</small>
            </strong>
            <p>
              {s.sub}
              <ArrowUpRight size={15} />
            </p>
          </button>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{tr('실시간 배차')}</p>
              <h2>{tr('마감시간이 가까운 오더')}</h2>
            </div>
            <button
              className="text-button"
              onClick={() => onNavigate('orders')}
            >
              {tr('전체 보기')}
              <ArrowRight size={15} />
            </button>
          </div>
          {urgent.length ? (
            urgent.map((o) => {
              const hub = hubs.find((h) => h.id === o.hubId);
              return (
                <button
                  className="dispatch-row"
                  key={o.id}
                  onClick={() => onOpen(o.id)}
                >
                  <div className="cargo-icon">
                    <Package size={22} />
                  </div>
                  <div className="dispatch-primary">
                    <strong>{o.merchantName}</strong>
                    <span>
                      {o.reference} <i>·</i> {o.items}
                    </span>
                  </div>
                  <div className="dispatch-destination">
                    <strong>{hub?.name}</strong>
                    <span>
                      <MapPin size={12} />
                      {o.boxes}
                      {tr('박스 ·')}
                      {o.weight}kg
                    </span>
                  </div>
                  <div className="dispatch-status">
                    <StatusBadge status={o.status} />
                    <small className={isLate(o) ? 'late' : ''}>
                      {tr(deadlineLabel(o.deadline))}
                    </small>
                  </div>
                  <ArrowUpRight size={16} className="muted" />
                </button>
              );
            })
          ) : (
            <Empty
              title={tr('진행 중인 오더가 없습니다')}
              description={tr(
                '새 오더를 접수하거나 배차 가능한 오더를 확인하세요.',
              )}
            >
              <button
                className="btn small"
                onClick={
                  role === 'driver' ? () => onNavigate('orders') : onCreate
                }
              >
                {role === 'driver' ? tr('오더 보기') : tr('첫 오더 접수')}
              </button>
            </Empty>
          )}
        </section>
        <aside className="hub-feature">
          <div className="hub-symbol">
            <Truck size={30} />
            <ArrowUpRight size={20} />
          </div>
          <p>
            {role === 'driver' ? tr('나의 지정 입고지') : tr('입고 운영 안내')}
          </p>
          <h2>{selectedHub?.name || tr('첫 입고지를\n등록하세요.')}</h2>
          {selectedHub ? (
            <>
              <div className="hub-cutoff">
                <span>{tr('기본 입고 마감')}</span>
                <strong>{selectedHub.cutoff}</strong>
              </div>
              <p>{selectedHub.address}</p>
              <a
                className="hub-link"
                href={mapLink(selectedHub.address, selectedHub.timezone)}
                target="_blank"
                rel="noreferrer"
              >
                {tr('지도에서 위치 확인')}
                <ArrowUpRight size={15} />
              </a>
              <small className="hub-footnote">
                {selectedHub.timezone === 'Asia/Shanghai'
                  ? tr('중국')
                  : tr('한국')}{' '}
                {tr('시간 · 실제 마감은 오더별 시간 기준')}
              </small>
            </>
          ) : (
            <button className="btn" onClick={() => onNavigate('hubs')}>
              {tr('입고지 관리')}
              <ArrowRight size={15} />
            </button>
          )}
        </aside>
      </div>
      <div className="workflow-strip">
        {[
          ['01', tr('오더 접수'), tr('고객 · 물량 · 패킹')],
          ['02', tr('QR 라벨 부착'), tr('박스마다 고유한 코드')],
          ['03', tr('기사 인수'), tr('배차 · QR 스캔')],
          ['04', tr('입고 확인'), tr('수량 검수 · 완료')],
        ].map(([n, title, sub]) => (
          <div key={n}>
            <b>{n}</b>
            <div>
              <strong>{tr(title)}</strong>
              <span>{sub}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="refresh-note">
        <RefreshCw size={12} />
        {tr('15초마다 자동 갱신 · 최신 1,000건 기준 ·')}{' '}
        {formatTime(new Date().toISOString(), undefined, locale)}
        {tr('한국 시간')}
      </p>
    </>
  );
}
