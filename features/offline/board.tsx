/* eslint-disable next/no-html-link-for-pages -- The offline shell is a standalone static document, so full navigation is required. */
'use client';
import { displayText } from '@/domain/i18n/translate';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import { deviceStore, type DeviceTask } from './storage';
import { Feedback } from '@/components/shared/controls';
import { message } from '@/lib/api';
import { formatTime } from '@/domain/orders';
export function DeviceQueue({ owner }: { owner: string }) {
  const { t: tr, locale } = useAppLocale();
  const [tasks, setTasks] = useState<DeviceTask[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function refresh() {
    const s = await deviceStore();
    s.activate(owner);
    setTasks(await s.list(owner));
  }
  useEffect(() => {
    let live = true;
    void deviceStore()
      .then(async (s) => {
        s.activate(owner);
        const rows = await s.list(owner);
        if (live) setTasks(rows);
      })
      .catch((e) => {
        if (live) setError(message(e));
      });
    return () => {
      live = false;
    };
  }, [owner]);
  async function runAction(
    fn: (s: Awaited<ReturnType<typeof deviceStore>>) => Promise<unknown>,
  ) {
    setBusy(true);
    setError('');
    try {
      await fn(await deviceStore());
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="billing-page">
      <h1>{tr('전송 · 스티커 출력 대기열')}</h1>
      <p>
        {tr(
          '이 기기에 저장한 작업입니다. 서버 확인 전 스캔은 완료 처리되지 않습니다. 프린터 출력 후에는 실제 스티커를 확인하고 출력 완료를 표시하세요.',
        )}
      </p>
      <p>
        {tr(
          '통신이 끊긴 상태에서 저장한 스티커를 출력하면 최근 수정 여부를 확인할 수 없습니다.',
        )}
      </p>
      <a className="btn secondary" href="/offline.html">
        {tr('오프라인 작업 화면')}
      </a>
      <button
        className="btn primary"
        disabled={busy}
        onClick={() => void runAction((s) => s.sync(owner))}
      >
        {tr('전송 재시도')}
      </button>
      <button
        className="btn secondary"
        disabled={busy}
        onClick={() => void runAction(async () => refresh())}
      >
        {tr('새로고침')}
      </button>
      <Feedback error={tr(error)} />
      {!tasks.length && <p>{tr('대기 작업이 없습니다.')}</p>}
      {tasks.map((t) => (
        <article className="tracking-summary" key={t.id}>
          <strong>
            {t.kind === 'scan' ? tr('QR 스캔') : tr('스티커 출력')} ·{' '}
            {displayText(t.payload.reference || t.payload.code || '')}
          </strong>
          <p>
            {formatTime(t.createdAt, undefined, locale)} ·{' '}
            {t.status === 'done'
              ? tr('완료')
              : t.status === 'failed'
                ? tr('확인 필요')
                : t.status === 'sending'
                  ? tr('전송 중')
                  : tr('대기')}
          </p>
          <Feedback error={tr(t.error)} />
          <div className="button-row">
            {t.kind === 'print' && t.status !== 'done' && (
              <>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() => void runAction((s) => s.printTask(t))}
                >
                  {tr('저장한 스티커 인쇄')}
                </button>
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() =>
                    void runAction((s) =>
                      s.update(owner, t.id, { status: 'done' }),
                    )
                  }
                >
                  {tr('실물 확인 · 출력 완료')}
                </button>
              </>
            )}
            {t.status === 'failed' && (
              <button
                className="btn secondary"
                onClick={() =>
                  void runAction(async (s) => {
                    await s.update(owner, t.id, {
                      status: 'pending',
                      error: '',
                    });
                    await s.sync(owner);
                  })
                }
              >
                {tr('조건 수정 후 재전송')}
              </button>
            )}
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => {
                if (
                  t.status === 'done' ||
                  confirm(
                    tr(
                      '이 기기의 대기 작업을 삭제할까요? 서버 처리 기록은 유지됩니다.',
                    ),
                  )
                )
                  void runAction((s) => s.remove(owner, t.id));
              }}
            >
              {tr('기기에서 삭제')}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
export function QueueSync({ owner }: { owner: string }) {
  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const s = await deviceStore();
        if (!active) return;
        s.activate(owner);
        await s.sync(owner);
      } catch {
        /* Pending items remain available in the queue. */
      }
    };
    void run();
    const timer = setInterval(() => void run(), 30000);
    window.addEventListener('online', run);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', run);
    };
  }, [owner]);
  return null;
}
