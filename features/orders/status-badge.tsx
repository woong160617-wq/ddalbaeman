'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { statusLabels, statusColors } from '@/domain/orders';
import type { Status } from '@/domain/types';
export function StatusBadge({ status }: { status: Status }) {
  const { t: tr } = useAppLocale();
  return (
    <span className={`badge ${statusColors[status]}`}>
      <span className="badge-dot" />
      {tr(statusLabels[status])}
    </span>
  );
}
