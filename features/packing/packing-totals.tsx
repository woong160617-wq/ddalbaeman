'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { PackingTotals as Totals } from '@/domain/packing/types';
export function PackingTotals({ totals }: { totals: Totals }) {
  const { t: tr } = useAppLocale();
  return (
    <div className="packing-totals">
      <span>
        <small>{tr('박스 · 품목')}</small>
        <b>
          {totals.boxCount}
          {tr('박스 ·')}
          {totals.itemCount}
          {tr('행')}
        </b>
      </span>
      <span>
        <small>{tr('총중량 / 순중량')}</small>
        <b>
          {(totals.grossGrams / 1000).toLocaleString()} /{' '}
          {(totals.netGrams / 1000).toLocaleString()} kg
        </b>
      </span>
      <span>
        <small>{tr('부피')}</small>
        <b>{(totals.volumeMm3 / 1e9).toFixed(6)} CBM</b>
      </span>
      <span>
        <small>{tr('단위별 수량')}</small>
        <b>
          {Object.entries(totals.units)
            .map(([unit, n]) => `${(n / 1000).toLocaleString()} ${unit}`)
            .join(' · ') || '—'}
        </b>
      </span>
    </div>
  );
}
