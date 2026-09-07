'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
export function NoticeBanner({
  role,
  merchantId,
  onNavigate,
}: {
  role: 'admin' | 'merchant';
  merchantId?: string;
  onNavigate: (view: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const { data } = useLiveResource<{
    total: number;
  }>(
    role === 'admin'
      ? '/api/alerts'
      : `/api/notices?unread=1${merchantId ? '&merchantId=' + encodeURIComponent(merchantId) : ''}`,
  );
  if (!data?.total) return null;
  return (
    <button
      className="transport-banner"
      onClick={() => onNavigate(role === 'admin' ? 'alerts' : 'notices')}
    >
      ⚠{' '}
      {role === 'admin'
        ? tr('확인이 필요한 항편 특이사항 {0}건', { '0': data.total })
        : tr('미열람 업체 공문 {0}건', { '0': data.total })}{' '}
      {tr('· 확인하기 →')}
    </button>
  );
}
