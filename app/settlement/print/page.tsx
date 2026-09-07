import { localizedMetadata } from '@/server/i18n';
import { SettlementPrintPage } from '@/features/settlement/print-page';
export async function generateMetadata() {
  return localizedMetadata({ title: '정산 산출서 · 딸배맨' });
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = (await searchParams) || {},
    query = new URLSearchParams();
  for (const key of [
    'partnerId',
    'direction',
    'currency',
    'period',
    'flightId',
  ])
    if (typeof raw[key] === 'string') query.set(key, raw[key]);
  return <SettlementPrintPage query={query.toString()} />;
}
