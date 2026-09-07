'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import type { FlightRow, RateUnit } from '@/domain/flights';
import { rateUnits } from '@/domain/flights';
import {
  currencies,
  currencyOptions,
  majorAmount,
  type Currency,
} from '@/domain/money';
import { post, message } from '@/lib/api';
import { WeightRulesForm } from '@/features/weights/rules-form';
import { defaultWeightRules, type WeightRules } from '@/domain/weights/types';
import { TariffRulesForm } from '@/features/tariffs/rules-form';
import {
  tariffDraft,
  tariffRulesFromDraft,
  type TariffDraft,
} from '@/features/tariffs/draft';
export function RateForm({
  flight,
  onClose,
  onSaved,
}: {
  flight: FlightRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [currency, setCurrency] = useState<Currency>('KRW');
  const prior = flight.rates.find((r) => r.currency === currency);
  const [tariffDrafts, setTariffDrafts] = useState<Record<string, TariffDraft>>(
    {},
  );
  const tariffs =
    tariffDrafts[currency] ||
    tariffDraft(prior?.tariffRules, currency, flight.timezone);
  const [rulesDraft, setRulesDraft] = useState<Record<string, WeightRules>>({});
  const defaults = defaultWeightRules();
  const rules: WeightRules = rulesDraft[currency] || {
    ...defaults,
    ...prior?.weightRules,
    merchant: prior?.weightRules?.merchant || defaults.merchant,
    driver: prior?.weightRules?.driver || defaults.driver,
  };
  const [draft, setDraft] = useState({
    currency: '',
    merchantUnit: 'kg',
    merchantRate: '',
    driverUnit: 'order',
    driverRate: '0',
  });
  const values =
    draft.currency === currency
      ? draft
      : {
          currency,
          merchantUnit: prior?.merchant?.unit || 'kg',
          merchantRate: prior?.merchant
            ? String(majorAmount(prior.merchant.unitPrice, currency))
            : '',
          driverUnit: prior?.driver?.unit || 'order',
          driverRate: prior?.driver
            ? String(majorAmount(prior.driver.unitPrice, currency))
            : '0',
        };
  function set(k: string, v: string) {
    setDraft({ ...values, [k]: v });
  }
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="flight-dialog">
        <DialogTitle>
          {flight.code}
          {tr('· 통화별 단가')}
        </DialogTitle>
        <DialogDescription>
          {tr(
            '저장 후 접수하는 오더부터 적용됩니다. 기존 오더·정산서의 금액은 유지됩니다.',
          )}
        </DialogDescription>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await post(`/api/flights/${flight.id}/rates`, {
                currency,
                revision: prior?.revision || '',
                flightRevision: flight.revision,
                merchantUnit: values.merchantUnit as RateUnit,
                merchantRate: Number(values.merchantRate),
                driverUnit: values.driverUnit as RateUnit,
                driverRate: Number(values.driverRate),
                weightRules: rules,
                tariffRules: tariffRulesFromDraft(
                  tariffs,
                  currency,
                  flight.timezone,
                ),
              });
              onSaved();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <Field label={tr('단가 통화')}>
              <Choice
                label={tr('단가 통화')}
                value={currency}
                onChange={(v) => setCurrency(v as Currency)}
                items={currencyOptions}
              />
            </Field>
            <div className="form-grid">
              {(['merchant', 'driver'] as const).map((kind) => (
                <section key={kind} className="rate-section">
                  <h3>
                    {kind === 'merchant'
                      ? tr('업주 청구 단가')
                      : tr('기사 지급 단가')}
                  </h3>
                  <Field label={tr('산출 단위')}>
                    <Choice
                      label={tr('{0} 단위', { '0': kind })}
                      value={values[`${kind}Unit`]}
                      onChange={(v) => set(`${kind}Unit`, v)}
                      items={rateUnits}
                    />
                  </Field>
                  <Field
                    label={tr('단가 ({0})', { '0': currencies[currency].name })}
                  >
                    <input
                      inputMode="decimal"
                      type="number"
                      required
                      min={
                        kind === 'merchant'
                          ? 1 / 10 ** currencies[currency].digits
                          : 0
                      }
                      step={1 / 10 ** currencies[currency].digits}
                      max={1e12 / 10 ** currencies[currency].digits}
                      value={values[`${kind}Rate`]}
                      onChange={(e) => set(`${kind}Rate`, e.target.value)}
                    />
                  </Field>
                </section>
              ))}
            </div>
            <WeightRulesForm
              value={rules}
              zone={flight.timezone}
              merchantUnit={values.merchantUnit}
              driverUnit={values.driverUnit}
              onChange={(r) => setRulesDraft({ ...rulesDraft, [currency]: r })}
            />
            <p className="help-text">
              {tr(
                '산정중량에 kg 단가를 곱한 금액은 통화의 최소 단위에서 반올림합니다.',
              )}
            </p>
            <TariffRulesForm
              value={tariffs}
              currency={currency}
              zone={flight.timezone}
              onChange={(v) =>
                setTariffDrafts({ ...tariffDrafts, [currency]: v })
              }
            />
            <Feedback error={tr(error)} />
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={onClose}>
                {tr('닫기')}
              </button>
              <button className="btn primary">
                {busy ? tr('저장 중…') : tr('단가 저장')}
              </button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
