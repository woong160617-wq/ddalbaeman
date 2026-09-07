'use client';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { HardwareProfile } from '@/domain/hardware/types';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback } from '@/components/shared/controls';
export function HardwareSelector({
  kind,
  onChange,
  disabled = false,
}: {
  kind: 'printer' | 'scale';
  onChange: (p: HardwareProfile | null) => void;
  disabled?: boolean;
}) {
  const { t: tr } = useAppLocale(),
    [page, setPage] = useState(0),
    [id, setId] = useState('');
  const { data, error, refresh } = useBillingResource<{
    rows: HardwareProfile[];
  }>('/api/hardware?page=' + page);
  return (
    <div>
      <Feedback error={tr(error)} />
      <div className="button-row">
        <select
          aria-label={tr('장비 프로필')}
          value={id}
          disabled={disabled}
          onChange={(e) => {
            setId(e.target.value);
            onChange(data?.rows.find((p) => p.id === e.target.value) || null);
          }}
        >
          <option value="">{tr('장비 선택')}</option>
          {data?.rows
            .filter((p) => p.kind === kind && p.active)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.model || tr('모델 미등록')}
              </option>
            ))}
        </select>
        <button
          className="btn"
          type="button"
          disabled={disabled}
          onClick={() => {
            setId('');
            onChange(null);
            void refresh();
          }}
        >
          {tr('새로고침')}
        </button>
      </div>
      <div className="button-row">
        <button
          className="text-button"
          type="button"
          disabled={disabled || !page}
          onClick={() => {
            setPage(page - 1);
            setId('');
            onChange(null);
          }}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="text-button"
          type="button"
          disabled={disabled || (data?.rows.length || 0) < 30}
          onClick={() => {
            setPage(page + 1);
            setId('');
            onChange(null);
          }}
        >
          {tr('다음')}
        </button>
      </div>
      <p className="help-text">
        {tr('장비 프로필은 장비 설정 메뉴에서 등록합니다.')}
      </p>
    </div>
  );
}
