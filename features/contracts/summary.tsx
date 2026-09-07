'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type {
  ContractAssessment,
  MerchantContract,
} from '@/domain/contracts/types';
import {
  contractBasisText,
  contractUnit,
} from '@/domain/contracts/presentation';
import { formatMoney } from '@/domain/money';
import { formatTime } from '@/domain/orders';
export function ContractSummary({
  contract,
}: {
  contract?: ContractAssessment;
}) {
  const { t: tr, locale } = useAppLocale();
  return (
    <small className="contract-summary">
      {contract ? (
        <>
          {contractBasisText(contract)}
          <br />
          {tr('계약 적용:')}
          {formatTime(contract.validFrom, undefined, locale)} ~{' '}
          {formatTime(contract.validUntil, undefined, locale)}
          {tr('(한국시간, 종료 미포함)')}
        </>
      ) : (
        tr('항편 기본 단가 적용')
      )}
    </small>
  );
}
export function ContractRates({
  contract,
  zone,
}: {
  contract: MerchantContract;
  zone: string;
}) {
  const { t: tr, locale } = useAppLocale();
  return (
    <details className="contract-summary">
      <summary>
        {tr('화주 계약:')}
        {contract.name}
      </summary>
      <p>
        {formatTime(contract.validFrom, zone, locale)} ~{' '}
        {formatTime(contract.validUntil, zone, locale)} ({zone}
        {tr(', 종료 미포함)')}
      </p>
      <ul>
        {contract.tiers.map((t, i) => (
          <li key={i}>
            {i === 0 ? 0 : contract.tiers[i - 1].upTo}
            {contractUnit(contract)}
            {tr('초과 ~')}{' '}
            {t.upTo === null
              ? tr('상한 없음')
              : tr('{0}{1} 이하', { '0': t.upTo, '1': contractUnit(contract) })}
            : {formatMoney(t.unitPrice, contract.currency, locale)}/
            {contractUnit(contract)}
          </li>
        ))}
      </ul>
      <p>{tr('해당 구간 단가 × 오더 전체 물량')}</p>
    </details>
  );
}
