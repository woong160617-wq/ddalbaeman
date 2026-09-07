'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { Currency } from '@/domain/money';
import type { TariffDraft } from './draft';
import { TariffPolicyFields } from './policy-fields';
export function TariffRulesForm({
  value,
  currency,
  zone,
  onChange,
}: {
  value: TariffDraft;
  currency: Currency;
  zone: string;
  onChange: (value: TariffDraft) => void;
}) {
  const { t: tr } = useAppLocale();
  return (
    <section className="tariff-rules-form">
      <h3>{tr('최소 운임·유류할증')}</h3>
      <p className="help-text">
        {tr(
          '단가 × 물량 → 건별 최소 운임 적용 → 그 운임에 유류할증을 한 번 더합니다. 기간별 요율은 직접 등록하며 기존 접수 금액은 유지됩니다.',
        )}
      </p>
      <div className="form-grid">
        {(['merchant', 'driver'] as const).map((kind) => (
          <section className="rate-section" key={kind}>
            <h3>{kind === 'merchant' ? tr('업주 청구') : tr('기사 지급')}</h3>
            <TariffPolicyFields
              value={value[kind]}
              currency={currency}
              zone={zone}
              onChange={(policy) => onChange({ ...value, [kind]: policy })}
            />
          </section>
        ))}
      </div>
      <p className="help-text">
        {tr(
          '기사 단가가 0이어도 최소 운임이 있으면 해당 금액을 지급합니다. 유류할증 포함 단가는 포함/미부과를 선택하세요.',
        )}
      </p>
    </section>
  );
}
