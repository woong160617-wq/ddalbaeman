import { localizedMetadata } from '@/server/i18n';
import { CustomsPrint } from '@/features/customs/print';
export async function generateMetadata() {
  return localizedMetadata({ title: '상업송장 · 딸배맨' });
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <CustomsPrint id={(await params).id} />;
}
