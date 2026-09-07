'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { Field } from '@/components/shared/controls';
import type { CustomsParty } from '@/domain/customs/types';
const fields: [keyof CustomsParty, string, number][] = [
  ['name', '업체·성명', 180],
  ['address', '주소', 500],
  ['phone', '연락처', 80],
  ['country', '국가코드', 2],
  ['postalCode', '우편번호', 30],
  ['taxId', '수출입자 식별번호', 100],
];
export function PartyFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CustomsParty;
  onChange: (p: CustomsParty) => void;
}) {
  const { t: tr } = useAppLocale();
  return (
    <section>
      <h3>{tr(label)}</h3>
      <div className="form-grid">
        {fields.map(([k, label, max]) => (
          <Field key={k} label={tr(label)}>
            <input
              maxLength={max}
              value={value[k]}
              onChange={(e) => onChange({ ...value, [k]: e.target.value })}
            />
          </Field>
        ))}
      </div>
    </section>
  );
}
