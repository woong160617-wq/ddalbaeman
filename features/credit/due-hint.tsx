'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import type { CreditAccount } from '@/domain/credit';
export function CreditDueHint({
  merchantId,
  currency,
  onApply,
}: {
  merchantId: string;
  currency: string;
  onApply: (date: string) => void;
}) {
  const { t: tr } = useAppLocale(),
    { data, error } = useLiveResource<{
      account: CreditAccount | null;
      recommendedDue: string | null;
    }>(
      merchantId
        ? '/api/credit/terms?' + new URLSearchParams({ merchantId, currency })
        : null,
      false,
    );
  if (error) return <p>{tr(error)}</p>;
  if (!data?.account || !data.recommendedDue) return null;
  return (
    <p>
      {tr('화주 결제 조건')} · {data.account.dueDays}
      {tr('일 이내')} · {data.account.timezone} ·{' '}
      <button
        className="text-button"
        type="button"
        onClick={() => onApply(data.recommendedDue!)}
      >
        {tr('계약 기한 적용')} {data.recommendedDue}
      </button>
    </p>
  );
}
