'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { Choice, Field } from '@/components/shared/controls';
import { localInput, toUtc } from '@/domain/orders';
import type { WeightPolicy, WeightRules } from '@/domain/weights/types';
function PolicyFields({
  value,
  onChange,
}: {
  value: WeightPolicy;
  onChange: (p: WeightPolicy) => void;
}) {
  const { t: tr } = useAppLocale();
  return (
    <div className="weight-policy-fields">
      <Field label={tr('중량 기준')}>
        <Choice
          label={tr('중량 기준')}
          value={value.basis}
          items={[
            { value: 'actual', label: tr('실중량') },
            { value: 'greater', label: tr('실중량·부피중량 중 큰 값') },
          ]}
          onChange={(basis) =>
            onChange({ ...value, basis: basis as WeightPolicy['basis'] })
          }
        />
      </Field>
      <Field label={tr('산정 순서')}>
        <Choice
          label={tr('산정 순서')}
          value={value.aggregation}
          items={[
            { value: 'shipment', label: tr('건 전체 합산 → 산정·올림') },
            { value: 'piece', label: tr('박스별 산정·올림 → 합산') },
          ]}
          onChange={(aggregation) =>
            onChange({
              ...value,
              aggregation: aggregation as WeightPolicy['aggregation'],
            })
          }
        />
      </Field>
      <Field
        label={tr('부피중량 제수 (cm³/kg)')}
        hint={tr(
          '계약한 서비스의 제수를 입력하세요. 5000·6000 등은 서비스에 따라 다릅니다.',
        )}
      >
        <input
          type="number"
          inputMode="numeric"
          required
          min={1000}
          max={100000}
          step={1}
          value={value.divisor || ''}
          onChange={(e) =>
            onChange({ ...value, divisor: Number(e.target.value) })
          }
        />
      </Field>
      <Field label={tr('중량 올림 단위')}>
        <Choice
          label={tr('중량 올림 단위')}
          value={String(value.roundingKg)}
          items={[0.01, 0.1, 0.5, 1].map((n) => ({
            value: String(n),
            label: tr('{0}kg 단위 올림', { '0': n }),
          }))}
          onChange={(n) => onChange({ ...value, roundingKg: Number(n) })}
        />
      </Field>
    </div>
  );
}
export function WeightRulesForm({
  value,
  onChange,
  zone,
  merchantUnit,
  driverUnit,
}: {
  value: WeightRules;
  onChange: (r: WeightRules) => void;
  zone: string;
  merchantUnit: string;
  driverUnit: string;
}) {
  const { t: tr } = useAppLocale();
  return (
    <section className="weight-rules-form">
      <h3>{tr('중량 산정·접수 적용 기간')}</h3>
      <Field label={tr('기준명 (회사·계약명)')}>
        <input
          required
          maxLength={80}
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </Field>
      <div className="form-grid">
        {(['validFrom', 'validUntil'] as const).map((key) => (
          <Field
            key={key}
            label={tr('{0} · {1}', {
              '0':
                key === 'validFrom'
                  ? tr('적용 시작 (포함)')
                  : tr('적용 종료 (미포함)'),
              '1': zone,
            })}
            hint={tr('비워두면 해당 방향의 기간 제한이 없습니다.')}
          >
            <input
              type="datetime-local"
              value={value[key] ? localInput(value[key], zone) : ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  [key]: e.target.value ? toUtc(e.target.value, zone) : null,
                })
              }
            />
          </Field>
        ))}
      </div>
      <p className="help-text">
        {tr(
          '오더 접수 시각 기준입니다. 미래 시작일을 저장하면 시작 전에는 이 단가로 접수할 수 없습니다. 기존 오더에는 소급 적용하지 않습니다.',
        )}
      </p>
      <div className="form-grid">
        {(['merchant', 'driver'] as const).map((kind) => (
          <section className="rate-section" key={kind}>
            <h3>
              {kind === 'merchant' ? tr('업주 청구중량') : tr('기사 지급중량')}
            </h3>
            {(kind === 'merchant' ? merchantUnit : driverUnit) === 'kg' ? (
              <PolicyFields
                value={value[kind]}
                onChange={(p) => onChange({ ...value, [kind]: p })}
              />
            ) : (
              <p className="help-text">
                {tr(
                  '박스·건 단가는 박스 수·건수로 산출합니다. kg 단가를 선택하면 중량 기준을 설정할 수 있습니다.',
                )}
              </p>
            )}
          </section>
        ))}
      </div>
    </section>
  );
}
