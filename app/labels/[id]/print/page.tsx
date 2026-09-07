import { StickerPrint } from '@/features/waybills/sticker-print';
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <StickerPrint id={(await params).id} />;
}
