'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Feedback } from '@/components/shared/controls';
import type { CostDetail } from '@/domain/costs/types';
import { CostDocument, exportCost } from './detail';
export function CostPrint({ id, runId }: { id: string; runId?: string }) {
  const { t: tr } = useAppLocale();
  const { data, error } = useBillingResource<CostDetail>(
    '/api/costs/' + id + (runId ? '?runId=' + encodeURIComponent(runId) : ''),
  );
  return (
    <main className="print-page">
      <div className="print-controls">
        <button
          className="btn primary"
          disabled={!data}
          onClick={() => window.print()}
        >
          {tr('인쇄 / PDF 저장')}
        </button>
        <button
          className="btn secondary"
          disabled={!data}
          onClick={() => data && exportCost(data)}
        >
          {tr('배부·지급 CSV')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      {!data && !error && <p>{tr('내역을 불러오는 중…')}</p>}
      {data && (
        <article className="statement-document">
          <header>
            <span>{tr('딸배맨 EXPRESS · 관리자 원가 자료')}</span>
            <h1>{tr('항편 원가 배부 내역서')}</h1>
          </header>
          <CostDocument data={data} />
        </article>
      )}
    </main>
  );
}
