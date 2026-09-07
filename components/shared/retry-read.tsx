'use client';
import { useAppLocale } from '@/features/i18n/provider';

export function RetryRead({
  error,
  loading,
  retry,
}: {
  error: string;
  loading: boolean;
  retry: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale();
  if (!error) return null;
  return (
    <button
      type="button"
      className="btn secondary"
      disabled={loading}
      onClick={() => void retry()}
    >
      {tr('조회 다시 시도')}
    </button>
  );
}
