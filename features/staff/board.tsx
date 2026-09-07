'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { staffProfiles } from '@/domain/staff';
import { post, message } from '@/lib/api';
import { formatTime } from '@/domain/orders';
interface Data {
  owner: boolean;
  supervisor: boolean;
  staff: {
    id: string;
    name: string;
    email: string;
    profile: string;
    revision: string;
  }[];
  approvals: {
    id: string;
    kind: string;
    summary: string;
    requesterName: string;
    status: string;
    reviewerName: string;
    reviewNote: string;
    createdAt: string;
    reviewedAt: string;
  }[];
  events: {
    id: string;
    memberId: string;
    profile: string;
    actorName: string;
    reason: string;
    createdAt: string;
  }[];
}
export function StaffBoard({ onUpdated }: { onUpdated: () => void }) {
  const { t: tr, locale } = useAppLocale();
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState(''),
    [profile, setProfile] = useState('reception'),
    [reason, setReason] = useState(''),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const {
    data,
    error: loadError,
    refresh,
  } = useLiveResource<Data>('/api/staff?page=' + page);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      await refresh();
      onUpdated();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const employee = data?.staff.find((s) => s.id === selected);
  return (
    <section className="billing-page">
      <h1>{tr('직원 권한 · 승인')}</h1>
      <p>
        {tr(
          '접수·창고·배차·회계의 업무를 분리합니다. 단가·계약 변경, 보상 기록, 정산서 취소 요청은 상급자가 검토 후 적용합니다.',
        )}
      </p>
      <Feedback error={error || loadError} />
      {data?.supervisor && (
        <section className="panel">
          <h2>{tr('직원 업무')}</h2>
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th>{tr('직원')}</th>
                  <th>{tr('업무')}</th>
                  <th>{tr('이메일')}</th>
                </tr>
              </thead>
              <tbody>
                {data.staff.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>
                      {s.profile === 'owner'
                        ? tr('소유자')
                        : tr(
                            staffProfiles.find((p) => p.value === s.profile)
                              ?.label || s.profile,
                          )}
                    </td>
                    <td>{s.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.owner && (
            <fieldset disabled={busy}>
              <Choice
                label={tr('직원 선택')}
                value={selected}
                onChange={(v) => {
                  setSelected(v);
                  setProfile(
                    data.staff.find((s) => s.id === v)?.profile || 'reception',
                  );
                }}
                items={data.staff
                  .filter((s) => s.profile !== 'owner')
                  .map((s) => ({
                    value: s.id,
                    label: s.name + ' · ' + s.email,
                  }))}
              />
              <Choice
                label={tr('담당 업무')}
                value={profile}
                onChange={setProfile}
                items={[...staffProfiles]}
              />
              <Field label={tr('권한 변경 사유')}>
                <input
                  value={reason}
                  maxLength={500}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
              <button
                className="btn primary"
                disabled={!employee || !reason.trim()}
                onClick={() =>
                  void run(() =>
                    post('/api/staff', {
                      memberId: selected,
                      profile,
                      revision: employee?.revision || '',
                      reason,
                    }),
                  )
                }
              >
                {tr('직원 권한 저장')}
              </button>
            </fieldset>
          )}
        </section>
      )}
      <h2>{tr('승인 요청')}</h2>
      <p>
        {tr(
          '승인 시 현재 상태를 다시 확인합니다. 그 사이 항편·계약·정산 내용이 변경되었다면 원래 화면에서 새 내용으로 요청하세요.',
        )}
      </p>
      {data?.approvals.length === 0 && (
        <p>{tr('등록된 승인 요청이 없습니다.')}</p>
      )}
      {data?.approvals.map((a) => (
        <article className="panel" key={a.id}>
          <strong>
            {tr(
              (
                {
                  rate: '항편 단가 변경',
                  contract: '화주 계약 변경',
                  compensation: '보상 기록',
                  invoice_void: '정산서 취소',
                } as Record<string, string>
              )[a.kind] || a.kind,
            )}{' '}
            ·{' '}
            {tr(
              (
                {
                  pending: '승인 대기',
                  applied: '승인·적용 완료',
                  rejected: '반려',
                } as Record<string, string>
              )[a.status] || a.status,
            )}
          </strong>
          <p className="whitespace-pre-wrap break-words">{a.summary}</p>
          <p>
            {a.requesterName} · {formatTime(a.createdAt, undefined, locale)}
          </p>
          {a.reviewedAt && (
            <p>
              {a.reviewerName} · {formatTime(a.reviewedAt, undefined, locale)} ·{' '}
              {a.reviewNote}
            </p>
          )}
          {a.status === 'pending' && data.supervisor && (
            <fieldset disabled={busy}>
              <Field label={tr('검토 사유')}>
                <input
                  value={notes[a.id] || ''}
                  maxLength={1000}
                  onChange={(e) =>
                    setNotes({ ...notes, [a.id]: e.target.value })
                  }
                />
              </Field>
              <div className="button-row">
                <button
                  className="btn primary"
                  disabled={!notes[a.id]?.trim()}
                  onClick={() =>
                    void run(() =>
                      post('/api/approvals/' + a.id, {
                        action: 'approve',
                        note: notes[a.id],
                      }),
                    )
                  }
                >
                  {tr('승인하고 적용')}
                </button>
                <button
                  className="btn"
                  disabled={!notes[a.id]?.trim()}
                  onClick={() =>
                    void run(() =>
                      post('/api/approvals/' + a.id, {
                        action: 'reject',
                        note: notes[a.id],
                      }),
                    )
                  }
                >
                  {tr('반려')}
                </button>
              </div>
            </fieldset>
          )}
        </article>
      ))}
      <div className="button-row">
        <button
          className="btn"
          disabled={!page || busy}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="btn"
          disabled={busy || !data || data.approvals.length < 30}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {data?.supervisor && (
        <>
          <h2>{tr('권한 변경 이력')}</h2>
          {data.events.map((e) => (
            <p key={e.id}>
              {formatTime(e.createdAt, undefined, locale)} ·{' '}
              {data.staff.find((s) => s.id === e.memberId)?.name || e.memberId}{' '}
              ·{' '}
              {tr(
                staffProfiles.find((p) => p.value === e.profile)?.label ||
                  e.profile,
              )}{' '}
              · {e.actorName} · {e.reason}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
