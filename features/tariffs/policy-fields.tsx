'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { Choice, Field } from '@/components/shared/controls';
import { currencies, type Currency } from '@/domain/money';
import { emptyPeriod, type PolicyDraft } from './draft';
export function TariffPolicyFields({
  value,
  currency,
  zone,
  onChange,
}: {
  value: PolicyDraft;
  currency: Currency;
  zone: string;
  onChange: (value: PolicyDraft) => void;
}) {
  const { t: tr } = useAppLocale();
  const updatePeriod = (index: number, key: string, next: string) =>
    onChange({
      ...value,
      periods: value.periods.map((p, i) =>
        i === index ? { ...p, [key]: next } : p,
      ),
    });
  return (
    <div className="tariff-policy-fields">
      <Field
        label={tr('건별 최소 운임 ({0}, 미적용 0)', {
          '0': currencies[currency].name,
        })}
      >
        <input
          required
          type="number"
          inputMode="decimal"
          min={0}
          max={1e12 / 10 ** currencies[currency].digits}
          step={1 / 10 ** currencies[currency].digits}
          value={value.minimum}
          onChange={(e) => onChange({ ...value, minimum: e.target.value })}
        />
      </Field>
      <Field label={tr('유류할증 방식')}>
        <Choice
          label={tr('유류할증 방식')}
          value={value.fuelMode}
          items={[
            { value: 'included', label: tr('단가에 포함 / 미부과') },
            { value: 'separate', label: tr('운임에 별도 부과') },
          ]}
          onChange={(v) =>
            onChange({ ...value, fuelMode: v as PolicyDraft['fuelMode'] })
          }
        />
      </Field>
      {value.fuelMode === 'separate' && (
        <>
          <p className="help-text">
            {tr('접수 시각에 맞는 기간을 적용합니다. 시작 포함·종료 미포함 (')}
            {zone}
            {tr('). 기간 공백에는 접수가 중단됩니다.')}
          </p>
          {value.periods.map((p, index) => (
            <section className="fuel-period" key={index}>
              <h4>
                {tr('유류할증 기간')}
                {index + 1}
              </h4>
              <Field label={tr('기간명')}>
                <input
                  required
                  maxLength={60}
                  value={p.label}
                  placeholder={tr('예: 9월 2주차 계약')}
                  onChange={(e) => updatePeriod(index, 'label', e.target.value)}
                />
              </Field>
              <div className="form-grid">
                {(['validFrom', 'validUntil'] as const).map((key) => (
                  <Field
                    key={key}
                    label={
                      key === 'validFrom'
                        ? tr('적용 시작')
                        : tr('적용 종료 (미포함)')
                    }
                  >
                    <input
                      required
                      type="datetime-local"
                      value={p[key]}
                      onChange={(e) => updatePeriod(index, key, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
              <Field label={tr('유류할증률 (%, 0~100)')}>
                <input
                  required
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  step={0.01}
                  value={p.percent}
                  onChange={(e) =>
                    updatePeriod(index, 'percent', e.target.value)
                  }
                />
              </Field>
              <Field label={tr('요율 근거·계약 메모 (해당 거래처에도 표시)')}>
                <input
                  required
                  maxLength={300}
                  value={p.source}
                  placeholder={tr('확정한 계약명·공식 공지 URL 등')}
                  onChange={(e) =>
                    updatePeriod(index, 'source', e.target.value)
                  }
                />
              </Field>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  onChange({
                    ...value,
                    periods: value.periods.filter((_, i) => i !== index),
                  })
                }
              >
                {tr('기간')}
                {index + 1}
                {tr('삭제')}
              </button>
            </section>
          ))}
          <button
            type="button"
            className="btn"
            disabled={value.periods.length >= 24}
            onClick={() =>
              onChange({ ...value, periods: [...value.periods, emptyPeriod()] })
            }
          >
            {tr('유류할증 기간 추가 (')}
            {value.periods.length}/24)
          </button>
        </>
      )}
    </div>
  );
}
