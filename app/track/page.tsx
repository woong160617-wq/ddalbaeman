import { localizedMetadata } from '@/server/i18n';
import { GuestTrackingPage } from '@/features/guest-tracking/tracking-page';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({
    title: '배송 조회 · 딸배맨',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
  });
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; scan?: string }>;
}) {
  const p = await searchParams;
  return (
    <GuestTrackingPage
      token={typeof p.code === 'string' ? p.code : ''}
      scan={
        typeof p.scan === 'string' && /^DBM:[a-f0-9-]{36}:\d{1,3}$/.test(p.scan)
          ? p.scan
          : ''
      }
    />
  );
}
