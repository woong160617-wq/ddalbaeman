'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { formatTime } from '@/domain/orders';
interface Summary {
  samples: number;
  serverErrors: number;
  p95: number | null;
  estimatedRequests: number;
}
interface Overview {
  summary: Summary;
  routes: (Summary & { route: string })[];
  checks: {
    id: string;
    kind: string;
    outcome: string;
    detail: string;
    actorName: string;
    createdAt: string;
  }[];
  counts: { orders: number; customers: number; members: number };
  lastMonitor: string | null;
  checkedAt: string;
}
export function OpsBoard() {
  const { t: tr, locale } = useAppLocale();
  const [hours, setHours] = useState('24'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState(''),
    [outcome, setOutcome] = useState('passed');
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<Overview>('/api/ops?hours=' + hours);
  async function check(kind: string) {
    setBusy(true);
    setError('');
    try {
      await post('/api/ops', {
        kind,
        outcome,
        note,
        requestId: crypto.randomUUID(),
      });
      setNote('');
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="billing-page">
      <h1>{tr('운영 상태 · 장애 관리')}</h1>
      <p>
        {tr(
          '업무 처리 후 서버에 기록한 표본입니다. 요청 주소의 개인정보와 입력 내용은 수집하지 않습니다.',
        )}
      </p>
      <Choice
        label={tr('조회 기간')}
        value={hours}
        onChange={setHours}
        items={[
          { value: '1', label: tr('최근 1시간') },
          { value: '24', label: tr('최근 24시간') },
          { value: '168', label: tr('최근 7일') },
        ]}
      />
      <Feedback error={error || loadError} />
      <div className="stats-grid">
        {[
          [tr('조회 표본 수'), data?.summary.samples],
          [tr('기록된 서버 오류'), data?.summary.serverErrors],
          [tr('표본 p95 상한(ms)'), data?.summary.p95 ?? '—'],
          [tr('전체 오더'), data?.counts.orders],
        ].map(([label, value]) => (
          <article className="panel" key={label}>
            <p>{label}</p>
            <h2>{value ?? '…'}</h2>
          </article>
        ))}
      </div>
      <p>
        {tr(
          '500 미만 응답은 10% 표본, 서버 오류는 전체 기록을 시도합니다. 통계 저장 실패·플랫폼 차단은 포함되지 않으며 p95는 구간 상한입니다. 데이터는 14일간 보관합니다.',
        )}
      </p>
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('업무 API')}</th>
              <th>{tr('조회 표본 수')}</th>
              <th>{tr('기록된 서버 오류')}</th>
              <th>{tr('표본 p95 상한(ms)')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.routes.map((r) => (
              <tr key={r.route}>
                <td>{r.route}</td>
                <td>{r.samples}</td>
                <td>{r.serverErrors}</td>
                <td>{r.p95 ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="panel">
        <h2>{tr('점검 실행 상태')}</h2>
        <p>
          {tr('마지막 점검')} ·{' '}
          {data?.lastMonitor
            ? formatTime(data.lastMonitor, undefined, locale)
            : tr('대기')}
        </p>
        <p>
          {tr(
            '상시 서버 예약 실행: 미설정. 현재는 관리자 화면이 열린 동안 점검합니다.',
          )}
        </p>
        <p>
          {tr(
            '플랫폼 백업·복구 상태: 미확인. 아래 기록은 관리자가 실제 확인한 결과이며 자동 백업 성공 표시가 아닙니다.',
          )}
        </p>
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => void check('integrity')}
        >
          {tr('DB 연결·데이터 정합성 점검')}
        </button>
      </section>
      <section className="panel">
        <h2>{tr('백업 · 복구 확인 기록')}</h2>
        <Field label={tr('점검 메모')}>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            placeholder={tr(
              '확인한 백업 시각, 복구 시험 대상과 결과를 입력하세요.',
            )}
          />
        </Field>
        <Choice
          label={tr('점검 결과')}
          value={outcome}
          onChange={setOutcome}
          items={[
            { value: 'passed', label: tr('확인 완료') },
            { value: 'failed', label: tr('확인 실패') },
          ]}
        />
        <button
          className="btn primary"
          disabled={busy || note.trim().length < 10}
          onClick={() => void check('backup_restore')}
        >
          {tr('실제 확인 결과 기록')}
        </button>
      </section>
      <h2>{tr('점검 이력')}</h2>
      {data?.checks.map((c) => (
        <article className="panel" key={c.id}>
          <strong>
            {tr(
              c.kind === 'integrity'
                ? '데이터 정합성'
                : '백업 · 복구 확인 기록',
            )}{' '}
            · {tr(c.outcome === 'passed' ? '확인 완료' : '확인 실패')}
          </strong>
          <p>
            {formatTime(c.createdAt, undefined, locale)} · {c.actorName}
          </p>
          <p className="break-all">{c.detail}</p>
        </article>
      ))}
    </section>
  );
}
