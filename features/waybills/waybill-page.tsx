'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { WaybillPanel } from './waybill-panel';
import Link from 'next/link';
export function WaybillPage({ id }: { id: string }) {
  const { t: tr } = useAppLocale();
  return (
    <main className="waybill-page">
      <Link className="text-button" href="/driver" prefetch={false}>
        {tr('← 운송 업무')}
      </Link>
      <WaybillPanel id={id} />
    </main>
  );
}
