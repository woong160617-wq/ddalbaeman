'use client';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback } from '@/components/shared/controls';
import { externalStageLabel } from '@/domain/integrations/types';
export function IntegrationHistory({ subjectId }: { subjectId: string }) {
  const { t: tr } = useAppLocale(),
    [page, setPage] = useState(0),
    { data, error } = useBillingResource<{
      rows: {
        id: string;
        action: string;
        record: string;
        actorName: string;
        createdAt: string;
      }[];
    }>(
      '/api/integrations/history?' +
        new URLSearchParams({ subjectId, page: String(page) }),
    );
  return (
    <section>
      <h2>{tr('운송 자료 처리 이력')}</h2>
      <Feedback error={tr(error)} />
      {data?.rows.map((e) => {
        const r = JSON.parse(e.record);
        return (
          <article key={e.id} className="packing-preview">
            <p>
              {e.createdAt} · {e.actorName} ·{' '}
              {tr(
                (
                  {
                    provider: '운송사 설정',
                    received: '자료 등록',
                    applied: '추적 반영됨',
                    failed: '재처리 필요',
                    dismissed: '자료 철회',
                    manual_delivery_report: '별도 전달 확인',
                  } as Record<string, string>
                )[e.action] || e.action,
              )}
            </p>
            <p>
              {r.name || r.provider || r.reference || r.input?.reference} ·{' '}
              {tr(r.reason || r.error || r.receipt || '')}
            </p>
            {r.input && (
              <p>
                {r.input.externalId} · {r.input.occurredAt} ·{' '}
                {tr(externalStageLabel(r.stage))} · {r.input.location} ·{' '}
                {r.input.note}
              </p>
            )}
            {r.codes && (
              <ul>
                {r.codes.map((c: { code: string; stage: string }) => (
                  <li key={c.code}>
                    {c.code} → {tr(externalStageLabel(c.stage))}
                  </li>
                ))}
              </ul>
            )}
          </article>
        );
      })}
      <div className="button-row">
        <button
          className="btn"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="btn"
          disabled={(data?.rows.length || 0) < 30}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
    </section>
  );
}
