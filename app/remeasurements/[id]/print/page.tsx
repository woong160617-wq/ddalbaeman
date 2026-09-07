import { localizedMetadata } from '@/server/i18n';
import { MeasurementPrint } from '@/features/remeasurements/print';
export async function generateMetadata() {
  return localizedMetadata({ title: '입고 실측·차액 내역서 · 딸배맨' });
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <MeasurementPrint id={(await params).id} />;
}
