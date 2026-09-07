import { NoticePrint } from '@/features/notices/notice-print';
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <NoticePrint id={(await params).id} />;
}
