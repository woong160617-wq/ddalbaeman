'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { Printer, Download } from 'lucide-react';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import type { SettlementData } from '@/domain/settlement';
import { Feedback } from '@/components/shared/controls';
import { StatementDocument } from './statement-document';
import { exportSettlement } from './export';
export function SettlementPrintPage({ query }: { query: string }) {
  const { t: tr } = useAppLocale();
  const { data, error } = useApiResource<SettlementData>(
    `/api/settlements?${query}`,
  );
  return (
    <main className="print-page">
      <div className="print-controls">
        <button className="btn" disabled={!data} onClick={() => window.print()}>
          <Printer size={18} />
          {tr('인쇄 / PDF 저장')}
        </button>
        <button
          className="btn"
          disabled={!data}
          onClick={() => data && exportSettlement(data)}
        >
          <Download size={18} />
          {tr('CSV 다운로드')}
        </button>
        <button className="btn" onClick={() => history.back()}>
          {tr('이전 화면')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      {data ? (
        <StatementDocument data={data} />
      ) : (
        !error && <p>{tr('정산서를 불러오는 중…')}</p>
      )}
    </main>
  );
}
