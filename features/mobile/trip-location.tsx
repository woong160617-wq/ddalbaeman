'use client';
import { useCallback, useEffect, useState, useRef } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { api, post } from '@/lib/api';

interface Trip {
  id: string;
  reference: string;
  lat?: number;
  lon?: number;
  accuracy?: number;
  measured?: number;
  expires?: number;
}
const url = '/api/trip-location';
function end(orderId: string, session: string) {
  void api(url, {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({ action: 'stop', orderId, session }),
  }).catch(() => {});
}
function Consent({ trip }: { trip: Trip }) {
  const { t } = useAppLocale(),
    [phase, phaseSet] = useState(''),
    [updated, setUpdated] = useState('');
  const active = useRef(false),
    token = useRef(''),
    gen = useRef(0),
    timer = useRef(0);
  const key = trip.id;
  const stop = useCallback(() => {
    gen.current++;
    window.clearTimeout(timer.current);
    if (token.current) end(key, token.current);
    token.current = '';
    if (active.current) phaseSet('stopped');
    active.current = false;
    setUpdated('');
  }, [key]);
  useEffect(() => {
    function visibility() {
      if (document.hidden) stop();
    }
    window.addEventListener('offline', stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('offline', stop);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', visibility);
      stop();
    };
  }, [stop]);
  async function start() {
    if (
      active.current ||
      !window.confirm(
        trip.reference +
          ' · ' +
          t('이 주문의 운송 중에만 배차 담당자와 대략적인 위치를 공유할까요?'),
      )
    )
      return;
    const seq = ++gen.current;
    active.current = true;
    phaseSet('starting');
    function lost() {
      if (seq === gen.current) stop();
    }
    function locate() {
      if (seq !== gen.current) return;
      if (document.hidden || !navigator.onLine || !navigator.geolocation) {
        lost();
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (p) => {
          if (seq !== gen.current || document.hidden) return;
          const { latitude, longitude, accuracy } = p.coords;
          void post(url, {
            action: 'fix',
            orderId: key,
            session: token.current,
            lat: Math.round(latitude * 1000) / 1000,
            lon: Math.round(longitude * 1000) / 1000,
            accuracy,
            measured: Math.round(p.timestamp),
          })
            .then(() => {
              if (seq !== gen.current) return;
              phaseSet('sharing');
              setUpdated(new Date(p.timestamp).toLocaleTimeString());
              timer.current = window.setTimeout(locate, 12000);
            })
            .catch(lost);
        },
        lost,
        { timeout: 14000, maximumAge: 0, enableHighAccuracy: false },
      );
    }
    try {
      const { session } = await post<{ session: string }>(url, {
        orderId: key,
        action: 'start',
        consent: true,
      });
      if (seq !== gen.current) {
        end(key, session);
        return;
      }
      token.current = session;
      locate();
    } catch {
      lost();
    }
  }
  const enabled = phase === 'sharing' || phase === 'starting';
  return (
    <div className="button-row">
      <strong>{trip.reference}</strong>
      {enabled ? (
        <>
          <output>
            {t(phase === 'sharing' ? '위치 공유 중' : '위치 확인 중')} {updated}
          </output>
          <button type="button" className="btn danger" onClick={stop}>
            {t('공유 중지')}
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn" onClick={() => void start()}>
            {t('위치 공유 동의')}
          </button>
          {phase === 'stopped' && (
            <output>{t('위치 공유가 종료되었습니다.')}</output>
          )}
        </>
      )}
    </div>
  );
}
export function TripLocations({
  driver,
  revision,
}: {
  driver: boolean;
  revision: string;
}) {
  const { t } = useAppLocale(),
    [rows, setRows] = useState<Trip[]>([]),
    [open, setOpen] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!driver && !open) return;
    let live = true,
      timer = 0;
    const prune = () => {
      if (!driver)
        setRows((old) => old.filter((r) => Number(r.expires) > Date.now()));
    };
    const clock = driver ? undefined : window.setInterval(prune, 1000);
    document.addEventListener('visibilitychange', prune);
    const poll = async () => {
      try {
        const started = Date.now();
        const result = await api<{ now: number; rows: Trip[] }>(url, {
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        });
        if (live) {
          setFailed(false);
          setRows(
            driver
              ? result.rows
              : result.rows
                  .map((r) => ({
                    ...r,
                    expires: started + Number(r.expires) - result.now,
                  }))
                  .filter((r) => r.expires > Date.now()),
          );
        }
      } catch {
        if (live) {
          setFailed(true);
          setRows([]);
        }
      } finally {
        if (live)
          timer = window.setTimeout(() => void poll(), driver ? 14000 : 7000);
      }
    };
    void poll();
    return () => {
      live = false;
      window.clearInterval(clock);
      document.removeEventListener('visibilitychange', prune);
      window.clearTimeout(timer);
    };
  }, [open, driver, revision]);
  if (driver)
    return rows.length ? (
      <section className="panel trip-share">
        <strong>
          {'GPS'} · {t('선택 사항')}
        </strong>
        <p>
          {t(
            '직접 인수한 주문만 공유합니다. 앱을 숨기면 중지되며 위치를 공유하지 않아도 배송할 수 있습니다.',
          )}
        </p>
        {rows.map((r) => (
          <Consent key={r.id} trip={r} />
        ))}
      </section>
    ) : null;
  return (
    <details
      className="panel"
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) setRows([]);
      }}
    >
      <summary>
        {'GPS'} · {t('기사 위치 확인')}
      </summary>
      {failed ? (
        <p>{t('새로고침')}</p>
      ) : !rows.length ? (
        <p>{t('현재 공유 중인 위치가 없습니다.')}</p>
      ) : (
        rows.map((r) => (
          <div key={r.id} className="button-row">
            <strong>{r.reference}</strong>{' '}
            <span>
              {new Date(r.measured!).toLocaleTimeString()} · ±{r.accuracy} {'m'}
            </span>
            <a
              className="text-button"
              rel="noreferrer"
              target="_blank"
              href={
                'https://www.google.com/maps/search/?api=1&query=' +
                r.lat +
                ',' +
                r.lon
              }
            >
              {r.lat}, {r.lon} ↗
            </a>
          </div>
        ))
      )}
    </details>
  );
}
