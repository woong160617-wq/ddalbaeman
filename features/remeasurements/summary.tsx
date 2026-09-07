'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type {
  MeasurementBasis,
  MeasuredPrice,
} from '@/domain/remeasurements/types';
import type { Currency } from '@/domain/money';
import { formatMoney } from '@/domain/money';
import { formatTime } from '@/domain/orders';
import { WeightSummary } from '@/features/weights/weight-summary';
import { TariffSummary } from '@/features/tariffs/summary';
import { ContractSummary } from '@/features/contracts/summary';
export function MeasurementSummary({ basis }: { basis?: MeasurementBasis }) {
  const { t: tr, locale } = useAppLocale();
  return basis ? (
    <p className="measurement-basis">
      {tr('실측 승인')}
      {basis.originalKg}kg → {basis.measuredKg}kg · {basis.approvedBy} ·{' '}
      {formatTime(basis.approvedAt, undefined, locale)}
      <br />
      {basis.reason}
    </p>
  ) : null;
}
export function PriceComparison({
  before,
  after,
  currency,
  beforeLabel = '변경 전',
  afterLabel = '실측 산출',
}: {
  before: MeasuredPrice;
  after: MeasuredPrice;
  currency: Currency;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const { t: tr, locale } = useAppLocale();
  return (
    <div className="measurement-comparison">
      {[
        [beforeLabel, before],
        [afterLabel, after],
      ].map(([label, value]) => {
        const p = value as MeasuredPrice;
        return (
          <section key={label as string}>
            <h4>{label as string}</h4>
            <strong>
              {p.weight}kg · {formatMoney(p.charge.amount, currency, locale)}
            </strong>
            <WeightSummary weight={p.charge.weight} />
            <ContractSummary contract={p.charge.contract} />
            <TariffSummary tariff={p.charge.tariff} currency={currency} />
            {!!p.measurements.length && (
              <details>
                <summary>
                  {tr('박스별 규격')}
                  {p.measurements.length}
                  {tr('종')}
                </summary>
                {p.measurements.map((r, i) => (
                  <p key={i}>
                    {r.count}
                    {tr('박스 ×')}
                    {r.weightKg}kg · {r.lengthCm} × {r.widthCm} × {r.heightCm}cm
                  </p>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}
