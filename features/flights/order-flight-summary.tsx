'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { OrderFlight } from '@/domain/flights';
import { flightStatuses, rateUnits } from '@/domain/flights';
import { formatTime } from '@/domain/orders';
import { formatMoney } from '@/domain/money';
import type { Currency } from '@/domain/money';
import { TariffSummary } from '@/features/tariffs/summary';
import { ContractSummary } from '@/features/contracts/summary';
import { MeasurementSummary as ApprovedMeasurement } from '@/features/remeasurements/summary';
import {
  MeasurementSummary,
  WeightSummary,
} from '@/features/weights/weight-summary';
export function OrderFlightSummary({
  flight,
  currency,
}: {
  flight: OrderFlight;
  currency: Currency;
}) {
  const { t: tr, locale } = useAppLocale();
  return (
    <section className="order-flight-summary">
      <header>
        <h3>
          {flight.code} · {flight.origin} → {flight.destination}
        </h3>
        <span className={`flight-status ${flight.status}`}>
          {tr(flightStatuses.find((s) => s.value === flight.status)?.label)}
        </span>
      </header>
      <p>
        {tr('출발')}
        {formatTime(flight.departureAt, flight.timezone, locale)}
        {tr('· 입고 마감')}{' '}
        {formatTime(flight.cutoffAt, flight.timezone, locale)} (
        {flight.timezone})
      </p>
      {(['merchant', 'driver'] as const).map((kind) => {
        const c = flight[kind];
        return (
          c && (
            <div key={kind}>
              <span>
                {kind === 'merchant' ? tr('업주 운송비') : tr('기사 지급액')}
              </span>
              <strong>{formatMoney(c.amount, currency, locale)}</strong>
              <small>
                {formatMoney(c.unitPrice, currency, locale)} × {c.quantity}
                {rateUnits
                  .find((u) => u.value === c.unit)
                  ?.label.replace(tr('당'), '')}{' '}
                {tr('· 접수 당시 단가')}
              </small>
              <WeightSummary weight={c.weight} />
              <ApprovedMeasurement basis={c.remeasurement} />
              <TariffSummary tariff={c.tariff} currency={currency} />
              {kind === 'merchant' && <ContractSummary contract={c.contract} />}
            </div>
          )
        );
      })}
      {flight.moved && (
        <p className="billing-hint">
          {tr('항편 이월 건입니다. 운송은')}
          {flight.code}
          {tr(', 단가·계약은 접수 당시')} {flight.bookedCode}
          {tr('기준을 유지합니다.')}
        </p>
      )}
      <MeasurementSummary rows={flight.measurements} />
    </section>
  );
}
