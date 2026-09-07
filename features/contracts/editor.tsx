'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { MerchantContract } from '@/domain/contracts/types';
import { contractTerms } from '@/domain/contracts/validation';
import { rateUnits, type FlightRow, type RateUnit } from '@/domain/flights';
import { localInput, toUtc } from '@/domain/orders';
import {
  currencies,
  majorAmount,
  toMinorUnits,
  type Currency,
} from '@/domain/money';
import { Field, Choice, Feedback } from '@/components/shared/controls';
import { post, patch, message } from '@/lib/api';
export function ContractEditor({
  flight,
  flightRevision,
  merchantId,
  currency,
  prior,
  onCancel,
  onSaved,
}: {
  flight: FlightRow;
  flightRevision: string;
  merchantId: string;
  currency: Currency;
  prior: MerchantContract | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [requestId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(prior?.name || '');
  const [unit, setUnit] = useState<RateUnit>(prior?.unit || 'kg');
  const [active, setActive] = useState(prior?.active ?? 1);
  const [from, setFrom] = useState(() =>
    localInput(prior?.validFrom || new Date().toISOString(), flight.timezone),
  );
  const [until, setUntil] = useState(() =>
    localInput(prior?.validUntil || flight.cutoffAt, flight.timezone),
  );
  const [tiers, setTiers] = useState(
    () =>
      prior?.tiers.map((t) => ({
        upTo: t.upTo === null ? '' : String(t.upTo),
        price: String(majorAmount(t.unitPrice, currency)),
      })) || [{ upTo: '', price: '' }],
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          const terms = contractTerms({
            merchantId,
            currency,
            name,
            unit,
            active,
            validFrom: toUtc(from, flight.timezone),
            validUntil: toUtc(until, flight.timezone),
            tiers: tiers.map((t, i) => ({
              upTo: i === tiers.length - 1 ? null : Number(t.upTo),
              unitPrice: toMinorUnits(Number(t.price), currency),
            })),
          });
          const data = {
            ...terms,
            requestId,
            flightRevision,
            revision: prior?.revision,
          };
          if (prior)
            await patch(
              `/api/flights/${flight.id}/contracts/${prior.id}`,
              data,
            );
          else await post(`/api/flights/${flight.id}/contracts`, data);
          onSaved();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <h3>{prior ? tr('계약 수정') : tr('새 화주 계약')}</h3>
        <Field label={tr('계약명')}>
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="form-grid">
          <Field label={tr('시작 ({0})', { '0': flight.timezone })}>
            <input
              required
              type="datetime-local"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label={tr('종료 (미포함)')}>
            <input
              required
              type="datetime-local"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          </Field>
          <Field label={tr('계약 단위')}>
            <Choice
              label={tr('계약 단위')}
              value={unit}
              items={rateUnits}
              onChange={(v) => setUnit(v as RateUnit)}
            />
          </Field>
          <Field label={tr('사용 상태')}>
            <Choice
              label={tr('계약 사용 상태')}
              value={String(active)}
              items={[
                { value: '1', label: tr('사용') },
                { value: '0', label: tr('중지') },
              ]}
              onChange={(v) => setActive(Number(v))}
            />
          </Field>
        </div>
        <p className="help-text">
          {tr(
            '오더 전체 물량이 속한 구간의 단가를 전체 물량에 곱합니다. 누진 계산이 아닙니다. kg 구간은 항편의 청구중량 기준입니다. 마지막 구간은 상한 없이 적용합니다.',
          )}
        </p>
        {tiers.map((t, index) => (
          <div className="contract-tier form-grid" key={index}>
            <Field
              label={tr('구간 {0} 상한 ({1}, 이하)', {
                '0': index + 1,
                '1': unit,
              })}
            >
              {index === tiers.length - 1 ? (
                <span className="help-text">{tr('상한 없음')}</span>
              ) : (
                <input
                  required
                  type="number"
                  inputMode="decimal"
                  min={unit === 'kg' ? 0.01 : 1}
                  step={unit === 'kg' ? 0.01 : 1}
                  value={t.upTo}
                  onChange={(e) =>
                    setTiers(
                      tiers.map((r, i) =>
                        i === index ? { ...r, upTo: e.target.value } : r,
                      ),
                    )
                  }
                />
              )}
            </Field>
            <Field
              label={tr('구간 {0} 단가 ({1}/{2})', {
                '0': index + 1,
                '1': currencies[currency].name,
                '2': unit,
              })}
            >
              <input
                required
                type="number"
                inputMode="decimal"
                min={1 / 10 ** currencies[currency].digits}
                step={1 / 10 ** currencies[currency].digits}
                value={t.price}
                onChange={(e) =>
                  setTiers(
                    tiers.map((r, i) =>
                      i === index ? { ...r, price: e.target.value } : r,
                    ),
                  )
                }
              />
            </Field>
            {tiers.length > 1 && (
              <button
                type="button"
                className="btn small"
                onClick={() => setTiers(tiers.filter((_, i) => i !== index))}
              >
                {tr('구간')}
                {index + 1}
                {tr('삭제')}
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="btn"
          disabled={unit === 'order' || tiers.length >= 20}
          onClick={() => setTiers([...tiers, { upTo: '', price: '' }])}
        >
          {tr('단가 구간 추가')}
        </button>
        <p className="help-text">
          {tr(
            '항편의 중량 산정·최소 운임·유류할증 설정은 함께 적용됩니다. 기사 지급 단가는 유지됩니다. 계약 만료·중지 또는 계약이 없는 시각에는 항편 기본 단가로 접수합니다.',
          )}
        </p>
        <Feedback error={tr(error)} />
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onCancel}>
            {tr('목록으로')}
          </button>
          <button className="btn primary">
            {busy ? tr('저장 중…') : tr('계약 저장')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
