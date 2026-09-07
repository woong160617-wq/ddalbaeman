import { DeliveryPrint } from '@/features/tracking/delivery-print';
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <DeliveryPrint id={(await params).id} />;
}
