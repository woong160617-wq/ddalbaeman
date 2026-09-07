'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { formatTime } from '@/domain/orders';
import type { Currency } from '@/domain/money';
import type { TariffAssessment, TariffPolicy } from '@/domain/tariffs/types';
import {
  tariffBasisText,
  tariffPolicyText,
} from '@/domain/tariffs/presentation';
export function TariffSummary({
  tariff,
  currency,
}: {
  tariff?: TariffAssessment;
  currency: Currency;
}) {
  const { t: tr, locale } = useAppLocale();
  if (!tariff) return null;
  return (
    <small className="tariff-summary">
      {tr(tariffBasisText(tariff, currency))}
      {tariff.period && (
        <>
          <br />
          {tr(tariff.period.label)} ·{' '}
          {formatTime(tariff.period.validFrom, undefined, locale)} ~{' '}
          {formatTime(tariff.period.validUntil, undefined, locale)}
          {tr('(한국시간, 종료 미포함)')}
          <br />
          {tr('근거:')}
          {tariff.period.source}
        </>
      )}
    </small>
  );
}
export function TariffPolicySummary({
  policy,
  currency,
  zone,
  label,
}: {
  policy?: TariffPolicy;
  currency: Currency;
  zone: string;
  label: string;
}) {
  const { t: tr, locale } = useAppLocale();
  if (!policy) return null;
  return (
    <div className="tariff-policy-summary">
      <small>
        {tr(label)}: {tr(tariffPolicyText(policy, currency))}
      </small>
      {policy.fuelMode === 'separate' && (
        <details>
          <summary>
            {tr(label)}
            {tr('유류할증 기간 보기')}
          </summary>
          <ul>
            {policy.periods.map((p) => (
              <li key={p.validFrom}>
                {tr(p.label)} · {p.basisPoints / 100}%<br />
                {formatTime(p.validFrom, zone, locale)} ~{' '}
                {formatTime(p.validUntil, zone, locale)} ({zone}
                {tr(', 종료 미포함)')}
                <br />
                {tr('근거:')}
                {p.source}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
