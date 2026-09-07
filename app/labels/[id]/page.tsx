import { WaybillPage } from '@/features/waybills/waybill-page';
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <WaybillPage id={(await params).id} />;
}
