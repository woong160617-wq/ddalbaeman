'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  PackageCheck,
  Pause,
  RefreshCw,
  Truck,
  Warehouse,
  MapPin,
  TriangleAlert,
} from 'lucide-react';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import type { Order } from '@/domain/types';
import {
  fleet,
  phases,
  scenarios,
  commands,
  reasons,
  active,
  battery,
  timeLeft,
  type Run,
  type RobotBoardData,
  type Scenario,
  type Command,
} from '@/domain/robots';

type Issue = (
  action: Command,
  run?: Run,
  extra?: Record<string, unknown>,
) => Promise<void>;
const preview = { reference: 'SIM', boxes: 2, weight: 3 };
export function RobotBoard({
  orders,
  onOpen,
}: {
  orders: Order[];
  onOpen: (id: string) => void;
}) {
  const { t } = useAppLocale();
  const [data, setData] = useState<RobotBoardData | null>(null);
  const [selected, setSelected] = useState('');
  const [failure, setFailure] = useState(''),
    [offline, setOffline] = useState(''),
    [busy, setBusy] = useState(false);
  const sequence = useRef(0),
    submitting = useRef(false),
    polling = useRef(false);
  const previous = useRef<{ fingerprint: string; key: string } | null>(null);
  const refresh = useCallback(async () => {
    if (polling.current || submitting.current) return;
    const current = ++sequence.current;
    polling.current = true;
    try {
      const snapshot = await post<RobotBoardData>('/api/robots', {
        action: 'sync',
      });
      if (current === sequence.current) {
        setData(snapshot);
        setOffline('');
      }
    } catch (e) {
      if (current === sequence.current) setOffline(message(e));
    } finally {
      if (current === sequence.current) polling.current = false;
    }
  }, []);
  const moving = data?.runs.some((r) =>
    ['moving', 'waiting', 'arrived'].includes(r.phase),
  );
  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refresh();
    };
    sync();
    const timer = setInterval(sync, moving ? 1500 : 8000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [refresh, moving]);
  const send: Issue = async (action, run, extra = {}) => {
    if (submitting.current) return;
    const payload = {
      action,
      runId: run?.id,
      revision: run?.revision,
      ...extra,
    };
    const fingerprint = JSON.stringify(payload);
    const key =
      previous.current?.fingerprint === fingerprint
        ? previous.current.key
        : crypto.randomUUID();
    previous.current = { fingerprint, key };
    submitting.current = true;
    sequence.current++;
    polling.current = false;
    setFailure('');
    setBusy(true);
    try {
      const result = await post<{ id: string }>('/api/robots', {
        ...payload,
        requestId: key,
      });
      previous.current = null;
      setSelected(result.id);
    } catch (e) {
      setFailure(message(e));
    } finally {
      submitting.current = false;
      await refresh();
      setBusy(false);
    }
  };
  return (
    <section className="robots">
      <div className="robot-toolbar">
        <h1>
          <Bot />
          {t('로봇 모의운행')}
        </h1>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setFailure('');
            void refresh();
          }}
        >
          <RefreshCw size={16} />
          {t('새로고침')}
        </button>
      </div>
      <div className="robot-disclaimer">
        <strong>{t('연습 중')}</strong>{' '}
        {t(
          '실물 로봇은 움직이지 않습니다. 주문, 입고, 서명, 정산은 바뀌지 않습니다.',
        )}
      </div>
      <Feedback error={t(offline || failure)} />
      {data && (
        <FleetView
          data={data}
          orders={orders}
          selected={selected}
          select={(id) => {
            setSelected(id);
            setFailure('');
          }}
          send={send}
          busy={busy || !!offline}
          onOpen={onOpen}
        />
      )}
    </section>
  );
}

export function FleetView({
  data,
  orders,
  selected,
  select,
  send,
  busy,
  onOpen,
}: {
  data: RobotBoardData;
  orders: Order[];
  selected: string;
  select: (id: string) => void;
  send: Issue;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const { t } = useAppLocale();
  const [source, setSource] = useState(''),
    [scenario, setScenario] = useState<Scenario>('normal');
  const current = data.runs.filter((r) => active(r.phase));
  const eligible = orders.filter(
    (o) => o.status === 'pending' && Date.parse(o.deadline) > data.now,
  );
  const choice = source ? eligible.find((o) => o.id === source) : preview;
  const occupied = !!source && current.some((r) => r.orderId === source);
  const run = data.runs.find((r) => r.id === selected) || data.runs[0];
  const alerts = current.filter(
    (r) => r.phase === 'stopped' || r.phase === 'arrived',
  );
  return (
    <>
      <div className="robot-fleet">
        {fleet.map((unit) => {
          const job = current.find((r) => r.robot === unit.id);
          return (
            <button
              type="button"
              key={unit.id}
              disabled={!job}
              aria-pressed={!!job && job.id === run?.id}
              onClick={() => job && select(job.id)}
            >
              <span>
                <Bot size={20} /> {unit.id}
              </span>
              <strong>{job ? t(phases[job.phase]) : t('배차 가능')}</strong>
              <small>
                {unit.boxes} {t('박스')} · {unit.kg} kg · {t('배터리')}{' '}
                {job ? battery(job) : unit.battery}%
              </small>
            </button>
          );
        })}
      </div>
      {alerts.length > 0 && (
        <div className="robot-alerts" aria-live="polite">
          {alerts.map((r) => (
            <button key={r.id} onClick={() => select(r.id)}>
              <TriangleAlert size={17} />
              {r.reference} ·{' '}
              {t(r.phase === 'stopped' ? reasons[r.reason] : phases[r.phase])}
            </button>
          ))}
        </div>
      )}
      <div className="robot-grid">
        <form
          className="robot-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (choice && !occupied && !busy)
              void send('create', undefined, {
                orderId: source || null,
                scenario,
              });
          }}
        >
          <h2>{t('모의운행 시작')}</h2>
          <Field label={t('연습할 주문')}>
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="">{t('가상 주문 · 박스 2개')}</option>
              {eligible.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.reference} · {o.boxes} {t('박스')} · {o.weight} kg
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('운행 상황')}>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value as Scenario)}
            >
              {Object.entries(scenarios).map(([key, label]) => (
                <option value={key} key={key}>
                  {t(label)}
                </option>
              ))}
            </select>
          </Field>
          <p>
            {t(
              '실제 주문은 번호와 물량만 참조합니다. 배차 대기 주문만 선택할 수 있습니다.',
            )}
          </p>
          {occupied && <p>{t('해당 주문이나 로봇이 이미 운행 중입니다.')}</p>}
          {!choice && <p>{t('원본 주문 변경')}</p>}
          <button
            type="submit"
            className="btn primary"
            disabled={
              busy || !choice || occupied || current.length >= fleet.length
            }
          >
            {t('로봇 자동 배차')}
            <ArrowRight size={17} />
          </button>
        </form>
        {run ? (
          <RunCard
            key={run.id}
            run={run}
            data={data}
            send={send}
            busy={busy}
            onOpen={onOpen}
          />
        ) : (
          <div className="robot-card robot-empty">
            <Bot size={54} />
            <h2>{t('가상 주문으로 시작해 보세요.')}</h2>
            <p>{t('자동 배차를 누르고 박스를 하나씩 확인하면 출발합니다.')}</p>
          </div>
        )}
      </div>
      {data.runs.length > 0 && (
        <div className="robot-card">
          <h2>{t('최근 모의운행')}</h2>
          <div className="robot-history">
            {data.runs.map((r) => (
              <button
                key={r.id}
                aria-pressed={r.id === run?.id}
                onClick={() => select(r.id)}
              >
                <b>{r.reference}</b>
                <span>{r.robot}</span>
                <span>{t(phases[r.phase])}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function RunCard({
  run: r,
  data,
  send,
  busy,
  onOpen,
}: {
  run: Run;
  data: RobotBoardData;
  send: Issue;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const { t, locale } = useAppLocale();
  const [pin, setPin] = useState('');
  const phase = r.phase;
  const canStop = phase === 'moving' || phase === 'waiting';
  function finish(action: 'human' | 'cancel') {
    if (
      window.confirm(
        t(
          action === 'human'
            ? '모의운행을 끝내고 사람이 맡을까요? 실제 배차는 주문 상세에서 진행하세요.'
            : '모의운행을 취소할까요?',
        ),
      )
    )
      void send(action, r);
  }
  return (
    <article className="robot-card robot-task">
      <div className="robot-toolbar">
        <b>
          {r.reference} · {r.robot}
        </b>
        <span>
          {r.boxes} {t('박스')} · {r.weight} kg
        </span>
      </div>
      <h2 aria-live="polite">{t(phases[phase])}</h2>
      <progress
        className="sr-only"
        aria-label={t('모의운행')}
        value={r.progress}
        max={100}
      />
      <div className="robot-track" aria-hidden="true">
        <Warehouse size={25} />
        <div>
          <span style={{ width: r.progress + '%' }} />
          <i style={{ left: r.progress + '%' }}>
            <Bot size={21} />
          </i>
        </div>
        <MapPin size={25} />
      </div>
      <div className="robot-toolbar">
        <small>
          {t('적재 확인')} {r.loaded} / {r.boxes}
        </small>
        <small>
          {r.progress}% · {t('배터리')} {battery(r)}%
        </small>
      </div>
      {phase === 'loading' && (
        <div className="robot-step">
          <p>{t('마지막 박스를 확인하면 자동으로 출발합니다.')}</p>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void send('load', r, { parcel: r.loaded + 1 })}
          >
            <PackageCheck size={18} />
            {t('박스')} #{r.loaded + 1} · {t('적재 확인')}
          </button>
        </div>
      )}
      {canStop && (
        <button
          type="button"
          className="btn robot-stop"
          disabled={busy}
          onClick={() => void send('stop', r)}
        >
          <Pause size={17} />
          {t('일시 중지')}
        </button>
      )}
      {phase === 'stopped' && (
        <div className="robot-step">
          <strong role="alert">{t(reasons[r.reason])}</strong>
          <p>
            {t(
              '문제가 해결되면 다시 진행하세요. 로봇을 교체하면 처음부터 적재합니다.',
            )}
          </p>
          <div className="robot-toolbar">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => void send('retry', r)}
            >
              {t('다시 진행')}
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => void send('replace', r)}
            >
              {t('로봇 교체')}
            </button>
          </div>
        </div>
      )}
      {phase === 'arrived' && (
        <form
          key={r.revision}
          className="robot-step"
          onSubmit={(e) => {
            e.preventDefault();
            void send('verify', r, { pin });
            setPin('');
          }}
        >
          <div className="robot-toolbar">
            <strong>
              {t('연습용 인계 번호')} · {r.pin}
            </strong>
            <span>{t('남은 시간 {0}초', { '0': timeLeft(r, data.now) })}</span>
          </div>
          {r.failures > 0 && (
            <p role="alert">
              {t('인계 번호 불일치')} · {r.failures} / 3
            </p>
          )}
          <Field label={t('연습용 인계 번호 6자리를 입력하세요.')}>
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
              inputMode="numeric"
              maxLength={6}
              pattern="[0-9]{6}"
              autoComplete="off"
            />
          </Field>
          <button className="btn primary" disabled={busy || pin.length !== 6}>
            {t('인계 확인')}
          </button>
        </form>
      )}
      {phase === 'verified' && (
        <p className="robot-done">
          <CheckCircle2 size={19} />
          {t('모의 인계 완료')}
        </p>
      )}
      {phase === 'changed' && (
        <p>{t('원본 주문이 바뀌어 모의운행을 종료했습니다.')}</p>
      )}
      {active(phase) && (
        <div className="robot-toolbar">
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => finish('human')}
          >
            <Truck size={16} />
            {t('사람에게 전환')}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => finish('cancel')}
          >
            {t('모의운행 취소')}
          </button>
        </div>
      )}
      {phase === 'human' &&
        (r.orderId ? (
          <button
            className="btn"
            onClick={() => {
              if (
                window.confirm(
                  r.reference +
                    ' · ' +
                    t('연습 화면을 나와 실제 주문을 열까요?'),
                )
              )
                onOpen(r.orderId!);
            }}
          >
            {t('실제 업무')} · {t('오더 상세')}
          </button>
        ) : (
          <p>{t('가상 주문입니다. 실제 주문이나 정산에 반영되지 않습니다.')}</p>
        ))}
      <details>
        <summary>{t('운행 기록')}</summary>
        <ol>
          {data.events
            .filter((e) => e.runId === r.id)
            .map((e, i) => (
              <li key={i}>
                <time>{new Date(e.at).toLocaleTimeString(locale)}</time> ·{' '}
                {e.robot} · {t(commands[e.action])} · {t(phases[e.phase])}{' '}
                {e.reason !== 'none' && t(reasons[e.reason])}
              </li>
            ))}
        </ol>
      </details>
    </article>
  );
}
