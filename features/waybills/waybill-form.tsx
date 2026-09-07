'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { WaybillFields } from '@/domain/waybills/types';
import { Field, Choice } from '@/components/shared/controls';
export function WaybillForm({
  value,
  onChange,
  disabled,
}: {
  value: WaybillFields;
  onChange: (v: WaybillFields) => void;
  disabled: boolean;
}) {
  const { t: tr } = useAppLocale();
  function input(
    key: keyof WaybillFields,
    label: string,
    max: number,
    tel = false,
  ) {
    return (
      <Field label={tr(label)}>
        <input
          required
          value={String(value[key])}
          maxLength={max}
          type={tel ? 'tel' : 'text'}
          autoComplete="off"
          disabled={disabled}
          onChange={(e) => onChange({ ...value, [key]: e.target.value })}
        />
      </Field>
    );
  }
  return (
    <div className="waybill-form">
      <fieldset disabled={disabled}>
        <legend>{tr('발송인 / Sender')}</legend>
        {input('senderName', tr('발송인 · 업체명'), 60)}
        {input('senderAddress', tr('발송 주소'), 180)}
        {input('senderPhone', tr('발송인 전화번호'), 30, true)}
      </fieldset>
      <fieldset disabled={disabled}>
        <legend>{tr('수하인 / Receiver')}</legend>
        {input('recipientName', tr('수하인 · 업체명'), 60)}
        {input('recipientAddress', tr('배송 주소'), 180)}
        {input(
          'recipientPhone',
          tr('수취인 전화번호 · 조회 확인에 사용'),
          30,
          true,
        )}
      </fieldset>
      <fieldset disabled={disabled}>
        <legend>{tr('화물')}</legend>
        {input('goods', tr('품명'), 120)}
        <div className="waybill-quantity">
          <Field label={tr('품목 수량')}>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={1000000}
              step={1}
              required
              value={value.quantity || ''}
              onChange={(e) =>
                onChange({ ...value, quantity: Number(e.target.value) })
              }
            />
          </Field>
          <Choice
            label={tr('단위')}
            value={value.unit}
            items={['PCS', 'SET', 'PAIR', 'BOX'].map((v) => ({
              value: v,
              label: v,
            }))}
            onChange={(v) => onChange({ ...value, unit: v })}
          />
        </div>
      </fieldset>
    </div>
  );
}
