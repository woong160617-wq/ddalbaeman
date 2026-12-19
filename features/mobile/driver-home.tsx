'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState, useEffect } from 'react';
import { MapPin, Phone, ScanLine, ArrowRight } from 'lucide-react';
import type { Order, Hub, Partner } from '@/domain/types';
import { deadlineLabel, formatTime } from '@/domain/orders';
import { formatMoney } from '@/domain/money';
import { jobsLeft } from '@/domain/sharing';
import {
  blockedText,
  place,
  rankOffers,
  reasonText,
  type Place,
} from '@/domain/dispatch';
import { locate } from '@/features/admin/place-field';
import { mapLink } from '@/domain/maps';
import { Empty } from '@/components/shared/controls';
import { StatusBadge } from '@/features/orders/status-badge';
export function DriverHome({
  orders,
  hubs,
  partner,
  onOpen,
  onClaim,
  onNavigate,
}: {
  orders: Order[];
  hubs: Hub[];
  partner?: Partner;
  onOpen: (id: string) => void;
  onClaim: (o: Order) => void;
  onNavigate: (v: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [windowMinutes, setWindowMinutes] = useState(0);
  const [showOffers, setShowOffers] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  // The courier's position is used for ordering on this phone only.
  const [here, setHere] = useState<Place | null>(null),
    [locating, setLocating] = useState<'' | 'busy' | 'failed'>('');
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const active = orders
    .filter(
      (o) =>
        o.driverId === partner?.id &&
        !['received', 'cancelled'].includes(o.status),
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const home = hubs.find((h) => h.id === partner?.hubId);
  const openJobs = orders.filter(
    (o) =>
      o.status === 'pending' &&
      (!partner || (partner.available && jobsLeft(partner) !== 0)) &&
      Date.parse(o.deadline) > clock &&
      !['cancelled', 'departed'].includes(o.flight?.status || ''),
  );
  // Jobs that suit this courier come first; the rest stay visible with the reason.
  const ranked = partner
    ? rankOffers({
        driver: partner,
        offers: openJobs,
        orders,
        now: clock,
        jobsLeft: jobsLeft(partner),
        from: here,
        hub: place(home?.lat, home?.lon),
      })
    : [];
  const fit = new Map(ranked.map((r) => [r.order.id, r]));
  const offers = partner
    ? ranked.map((r) => r.order)
    : openJobs.sort((a, b) => a.deadline.localeCompare(b.deadline));
  const choosing = showOffers || !active.length;
  const tasks = choosing
    ? offers.filter(
        (o) =>
          !windowMinutes ||
          Date.parse(o.pickupAt) <= clock + windowMinutes * 60000,
      )
    : active;
  const hub = hubs.find((h) => h.id === partner?.hubId);
  return (
    <section className="driver-home">
      <div className="phone-page-heading">
        <p>{tr('입고 마감 순서로 확인하세요')}</p>
        <h1>{tr('오늘의 운송')}</h1>
      </div>
      <div className="driver-quick-stats">
        <button onClick={() => setShowOffers(false)}>
          <strong>{active.length}</strong>
          {tr('진행 중')}
        </button>
        <button onClick={() => setShowOffers(true)}>
          <strong>{offers.length}</strong>
          {tr('배차 가능')}
        </button>
        <button onClick={() => onNavigate('billing')}>
          <strong>
            <ArrowRight size={24} />
          </strong>
          {tr('내 정산서')}
        </button>
      </div>
      <button
        className="btn primary phone-scan-button"
        onClick={() => onNavigate('scan')}
      >
        <ScanLine size={25} />
        {tr('QR 스캔으로 박스 인수')}
      </button>
      {hub && (
        <div className="phone-hub">
          <strong>
            <MapPin size={18} />
            {hub.name}
          </strong>
          {hub.sharing && (
            <p>
              {hub.company} · {hub.sharing.opens}–{hub.sharing.closes}
            </p>
          )}
          <p>{hub.address || tr('배차 후 확인')}</p>
          {hub.address && (
            <div>
              <a
                href={mapLink(hub.address, hub.timezone)}
                target="_blank"
                rel="noreferrer"
              >
                {tr('입고지 길찾기')}
              </a>
              <a href={`tel:${hub.phone}`}>
                <Phone size={15} />
                {tr('창고 전화')}
              </a>
            </div>
          )}
        </div>
      )}
      <h2>{choosing ? tr('배차 가능한 오더') : tr('진행 중인 운송')}</h2>
      {choosing && !!partner && (
        <p>
          {tr('내 이동 수단과 진행 중인 픽업에 맞는 일감부터 보여 줍니다.')}
        </p>
      )}
      {choosing && !!partner && (
        <div className="near-jobs">
          <button
            className={here ? 'btn primary' : 'btn'}
            aria-pressed={!!here}
            disabled={locating === 'busy'}
            onClick={async () => {
              if (here) return setHere(null);
              setLocating('busy');
              const spot = await locate();
              setHere(spot);
              setLocating(spot ? '' : 'failed');
            }}
          >
            <MapPin size={17} />
            {tr('내 위치에서 가까운 일감부터 보기')}
          </button>
          <small>
            {locating === 'failed'
              ? tr(
                  '위치를 가져오지 못했습니다. 브라우저의 위치 권한을 확인하세요.',
                )
              : tr('내 위치는 이 휴대폰 안에서만 쓰고 서버로 보내지 않습니다.')}
          </small>
        </div>
      )}
      {choosing && (
        <div className="button-row wrap">
          {[
            [0, tr('전체')],
            [30, tr('30분 내 픽업 준비')],
            [60, tr('1시간 내 픽업 준비')],
          ].map(([n, label]) => (
            <button
              key={n}
              className={windowMinutes === n ? 'btn primary' : 'btn'}
              aria-pressed={windowMinutes === n}
              onClick={() => setWindowMinutes(Number(n))}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {tasks.slice(0, 8).map((o) => (
        <article className="driver-task-card" key={o.id}>
          <header>
            <strong>{o.merchantName}</strong>
            <StatusBadge status={o.status} />
          </header>
          <p>
            {o.items} · {o.boxes}
            {tr('박스 ·')}
            {o.weight}kg
          </p>
          {o.flight && (
            <p className="accent-text">
              {o.flight.code} · {o.flight.origin} → {o.flight.destination}
            </p>
          )}
          {o.driverId && o.driverId === partner?.id && o.status !== 'issue' && (
            <div className="driver-handover">
              {o.pickedCount < o.boxes && (
                <b>{tr('미인수 {0}박스', { 0: o.boxes - o.pickedCount })}</b>
              )}
              {o.pickedCount > o.receivedCount && (
                <span>
                  {tr('인수 후 미입고 {0}박스', {
                    0: o.pickedCount - o.receivedCount,
                  })}
                </span>
              )}
            </div>
          )}
          {choosing &&
            (fit.get(o.id)?.pick || !!fit.get(o.id)?.reasons.length) && (
              <p className="offer-reasons">
                {fit.get(o.id)!.pick && <b>{tr('추천')}</b>}
                {fit.get(o.id)!.reasons.map((r) => (
                  <span key={r}>{tr(reasonText[r])}</span>
                ))}
              </p>
            )}
          {choosing && !!o.pickupArea && (
            <p>
              <MapPin size={15} /> {tr('픽업 동네')} · {o.pickupArea}
              {typeof fit.get(o.id)?.km === 'number' &&
                ' · ' +
                  tr('약 {0}km 이동', {
                    0: Math.max(1, Math.round(fit.get(o.id)!.km!)),
                  })}
            </p>
          )}
          {choosing &&
            !o.pickupArea &&
            typeof fit.get(o.id)?.km === 'number' && (
              <p>
                <MapPin size={15} />{' '}
                {tr('약 {0}km 이동', {
                  0: Math.max(1, Math.round(fit.get(o.id)!.km!)),
                })}
              </p>
            )}
          {choosing && (
            <p>
              {tr('픽업 준비')} ·{' '}
              {formatTime(o.pickupAt, hub?.timezone, locale)}
            </p>
          )}
          <div className="driver-deadline">
            <b>{tr(deadlineLabel(o.deadline))}</b>
            <span>
              {formatTime(
                o.deadline,
                hubs.find((h) => h.id === o.hubId)?.timezone,
                locale,
              )}
              {tr('까지 입고')}
            </span>
          </div>
          {choosing && !o.flight?.driver && (
            <p>{tr('보수는 배차 전에 관리자와 확인하세요.')}</p>
          )}
          {o.flight?.driver && (
            <p>
              {tr('예상 지급')}{' '}
              <strong>
                {formatMoney(o.flight.driver.amount, o.currency, locale)}
              </strong>
            </p>
          )}
          {choosing && !!fit.get(o.id)?.blocked && (
            <p className="accent-text">
              {tr(blockedText[fit.get(o.id)!.blocked as 'boxes' | 'weight'])}
            </p>
          )}
          <button
            className="btn primary"
            disabled={choosing && !!fit.get(o.id)?.blocked}
            onClick={() => (o.status === 'pending' ? onClaim(o) : onOpen(o.id))}
          >
            {o.status === 'pending' ? tr('배차받기') : tr('운송 계속하기')}
            <ArrowRight size={17} />
          </button>
          {o.driverId === partner?.id && (
            <a className="btn" href={`/labels/${o.id}`}>
              {tr('스티커 B/L 작성 · 출력')}
            </a>
          )}
          {o.driverId === partner?.id && (
            <div className="driver-contact">
              <a href={`tel:${o.pickupPhone}`}>
                <Phone size={17} />
                {tr('픽업 전화')}
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href={mapLink(o.pickupAddress, hub?.timezone)}
              >
                <MapPin size={17} />
                {tr('픽업 길찾기')}
              </a>
            </div>
          )}
        </article>
      ))}
      <button className="btn" onClick={() => onNavigate('orders')}>
        {tr('오더 목록')}
      </button>
      {!tasks.length && (
        <Empty
          title={tr('현재 처리할 오더가 없습니다')}
          description={
            choosing && windowMinutes
              ? tr('다른 준비 시간을 선택하세요.')
              : tr('운행 상태와 지정 입고지를 확인하세요.')
          }
        />
      )}
    </section>
  );
}
