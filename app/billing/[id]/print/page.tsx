import { localizedMetadata } from '@/server/i18n';
import { InvoicePrint } from '@/features/settlement/invoice-print';
export async function generateMetadata() {
  return localizedMetadata({ title: '정산 명세서 · 딸배맨' });
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <InvoicePrint id={(await params).id} />;
}
