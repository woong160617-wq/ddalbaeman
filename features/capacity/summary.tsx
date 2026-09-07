'use client';
import {
  capacityWarnings,
  type CapacityLimit,
  type CapacityTotals,
  type CapacitySummary,
} from '@/domain/capacity/types';
import { useAppLocale } from '@/features/i18n/provider';
const units = {
  grams: { label: '중량 kg', scale: 1000 },
  volumeMm3: { label: '부피 CBM', scale: 1e9 },
  boxes: { label: '박스', scale: 1 },
};
export function CapacityTotal({
  title,
  total,
  limit,
}: {
  title: string;
  total: CapacityTotals;
  limit: CapacityLimit;
}) {
  const { t: tr } = useAppLocale(),
    warnings = capacityWarnings(total, limit);
  return (
    <article className="packing-preview">
      <h3>
        {tr(title)} · {total.orders}
        {tr('건')}
      </h3>
      <dl>
        {(Object.keys(units) as (keyof typeof units)[]).map((k) => {
          const u = units[k],
            w = warnings.find((w) => w.key === k);
          return (
            <div key={k}>
              <dt>{tr(u.label)}</dt>
              <dd>
                <strong>
                  {(total[k] / u.scale).toLocaleString(undefined, {
                    maximumFractionDigits: 6,
                  })}
                </strong>{' '}
                /{' '}
                {limit[k]
                  ? (limit[k] / u.scale).toLocaleString()
                  : tr('한도 미설정')}{' '}
                {w && (
                  <output className="accent-text">
                    {' '}
                    · {tr(w.exceeded ? '한도 초과' : '한도 임박')}{' '}
                    {(w.ratio * 100).toFixed(1)}%
                  </output>
                )}
              </dd>
              {limit[k] > 0 && (
                <progress
                  aria-label={tr(title) + ' ' + tr(u.label)}
                  value={Math.min(total[k], limit[k])}
                  max={limit[k]}
                />
              )}
            </div>
          );
        })}
      </dl>
      {(total.unknownWeight > 0 || total.unknownVolume > 0) && (
        <p className="packing-note">
          {tr('미확인 중량')} {total.unknownWeight}
          {tr('건')} · {tr('미확인 부피')} {total.unknownVolume}
          {tr('건')} · {tr('현재 합계에 미확인 값은 포함되지 않습니다.')}
        </p>
      )}
    </article>
  );
}
export function CapacitySummaryCards({
  summary,
  limit,
}: {
  summary: CapacitySummary;
  limit: CapacityLimit;
}) {
  return (
    <div className="cost-grid">
      <CapacityTotal title="예약 전체" total={summary.booked} limit={limit} />
      <CapacityTotal
        title="입고 스캔 완료"
        total={summary.received}
        limit={limit}
      />
      <CapacityTotal title="탑재 확인" total={summary.loaded} limit={limit} />
    </div>
  );
}
