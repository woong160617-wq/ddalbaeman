import { ProfitReport } from '@/features/costs/report';
import { LocalizedText } from '@/features/i18n/text';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; flightId?: string }>;
}) {
  const p = await searchParams;
  return (
    <main className="print-page cost-profit-print">
      <article className="statement-document">
        <header>
          <span>
            <LocalizedText value="딸배맨 EXPRESS · 관리자 원가 자료" />
          </span>
          <h1>
            <LocalizedText value="항편 · 화주별 손익 내역서" />
          </h1>
        </header>
        <ProfitReport
          printing
          initialPeriod={p.period}
          initialFlightId={p.flightId}
        />
      </article>
    </main>
  );
}
