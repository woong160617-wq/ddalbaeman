'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Choice, Feedback } from '@/components/shared/controls';
import type { CreditRequest } from '@/domain/credit';
import { post, message } from '@/lib/api';
import { formatTime } from '@/domain/orders';
export function CreditRequests({
  rows,
  review,
  onUpdated,
  onOrder,
}: {
  rows: CreditRequest[];
  review: boolean;
  onUpdated: () => void;
  onOrder: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale(),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [hours, setHours] = useState('24'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function run(row: CreditRequest, action: string) {
    setBusy(true);
    setError('');
    try {
      const r = await post<{ id: string }>('/api/credit/requests/' + row.id, {
        action,
        note: notes[row.id],
        hours: Number(hours),
      });
      onUpdated();
      if (action === 'submit') onOrder(r.id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>{tr('한도 초과 접수 · 예외 승인')}</h2>
      <p>
        {tr(
          '보류된 접수 내용이 보존됩니다. 승인 유효시간 안에 접수 버튼을 눌러야 오더가 생성됩니다. 운임·항편 조건이 바뀌면 새 오더로 다시 요청하세요.',
        )}
      </p>
      <Feedback error={error} />
      {review && (
        <Choice
          label={tr('승인 후 접수 가능 시간')}
          value={hours}
          onChange={setHours}
          items={[8, 24, 48, 72].map((h) => ({
            value: String(h),
            label: String(h) + ' ' + tr('시간'),
          }))}
        />
      )}
      {!rows.length && <p>{tr('보류된 접수 요청이 없습니다.')}</p>}
      {rows.map((r) => (
        <article className="panel" key={r.id}>
          <strong>
            {tr(
              (
                {
                  pending: '승인 대기',
                  approved: '예외 승인',
                  rejected: '반려',
                  used: '접수 완료',
                } as Record<string, string>
              )[r.status] || r.status,
            )}
          </strong>
          <p>{r.summary}</p>
          <p>
            {tr(r.reason)} · {r.requesterName} ·{' '}
            {formatTime(r.createdAt, undefined, locale)}
          </p>
          {r.reviewedAt && (
            <p>
              {r.reviewerName} · {r.reviewNote} ·{' '}
              {formatTime(r.reviewedAt, undefined, locale)}
            </p>
          )}
          {r.expiresAt && (
            <p>
              {tr('승인 접수 기한')} ·{' '}
              {formatTime(r.expiresAt, undefined, locale)}
            </p>
          )}
          {r.status === 'pending' && review && (
            <fieldset disabled={busy}>
              <Field label={tr('예외 검토 사유')}>
                <input
                  value={notes[r.id] || ''}
                  maxLength={1000}
                  onChange={(e) =>
                    setNotes({ ...notes, [r.id]: e.target.value })
                  }
                />
              </Field>
              <div className="button-row">
                <button
                  className="btn primary"
                  disabled={!notes[r.id]?.trim()}
                  onClick={() => void run(r, 'approve')}
                >
                  {tr('예외 접수 승인')}
                </button>
                <button
                  className="btn"
                  disabled={!notes[r.id]?.trim()}
                  onClick={() => void run(r, 'reject')}
                >
                  {tr('반려')}
                </button>
              </div>
            </fieldset>
          )}
          {r.status === 'approved' && (
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => void run(r, 'submit')}
            >
              {tr('승인된 내용으로 오더 접수')}
            </button>
          )}
          {r.status === 'used' && (
            <button className="text-button" onClick={() => onOrder(r.id)}>
              {tr('접수 오더 보기')}
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
