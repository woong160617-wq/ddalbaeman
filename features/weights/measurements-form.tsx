'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { Field } from '@/components/shared/controls';
export interface MeasurementDraft {
  key: string;
  count: string;
  weightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}
export function measurementValues(rows: MeasurementDraft[]) {
  return rows.map((r) => ({
    count: Number(r.count),
    weightKg: Number(r.weightKg),
    lengthCm: Number(r.lengthCm),
    widthCm: Number(r.widthCm),
    heightCm: Number(r.heightCm),
  }));
}
export function MeasurementsForm({
  rows,
  onChange,
  required,
  onUseTotals,
}: {
  rows: MeasurementDraft[];
  onChange: (rows: MeasurementDraft[]) => void;
  required: boolean;
  onUseTotals: (boxes: number, weight: number) => void;
}) {
  const { t: tr } = useAppLocale();
  const values = measurementValues(rows);
  const totalBoxes = values.reduce((s, r) => s + r.count, 0);
  const totalWeight =
    values.reduce((s, r) => s + Math.round(r.weightKg * 100) * r.count, 0) /
    100;
  const validTotals =
    values.length > 0 &&
    values.every(
      (r) =>
        Number.isInteger(r.count) &&
        r.count > 0 &&
        r.weightKg >= 0.01 &&
        Math.abs(r.weightKg * 100 - Math.round(r.weightKg * 100)) < 0.000001,
    ) &&
    totalBoxes <= 300 &&
    totalWeight <= 30000;
  return (
    <section className="measurements-form">
      <h3>
        {tr('박스 규격')}
        {required ? tr('* 필수') : tr('(선택)')}
      </h3>
      <p className="help-text">
        {tr(
          '포장한 박스의 실중량과 외측 치수를 입력하세요. 치수와 중량이 같은 박스는 한 줄로 묶을 수 있습니다. 최대 50종·300박스.',
        )}
      </p>
      {rows.map((r, i) => (
        <div key={r.key} className="measurement-row">
          <strong>
            {tr('규격')}
            {i + 1}
          </strong>
          <div className="measurement-inputs">
            {(
              [
                ['count', tr('박스 수'), 1, 300, 1],
                ['weightKg', tr('1개 실중량(kg)'), 0.01, 30000, 0.01],
                ['lengthCm', tr('가로(cm)'), 0.1, 1000, 0.1],
                ['widthCm', tr('세로(cm)'), 0.1, 1000, 0.1],
                ['heightCm', tr('높이(cm)'), 0.1, 1000, 0.1],
              ] as const
            ).map(([key, label, min, max, step]) => (
              <Field key={key} label={tr(label)}>
                <input
                  type="number"
                  inputMode={key === 'count' ? 'numeric' : 'decimal'}
                  required
                  min={min}
                  max={max}
                  step={step}
                  value={r[key]}
                  onChange={(e) =>
                    onChange(
                      rows.map((row) =>
                        row.key === r.key
                          ? { ...row, [key]: e.target.value }
                          : row,
                      ),
                    )
                  }
                />
              </Field>
            ))}
          </div>
          <button
            type="button"
            className="btn small"
            aria-label={tr('규격 {0} 삭제', { '0': i + 1 })}
            onClick={() => onChange(rows.filter((row) => row.key !== r.key))}
          >
            {tr('삭제')}
          </button>
        </div>
      ))}
      <div className="button-row">
        <button
          type="button"
          className="btn small"
          disabled={rows.length >= 50}
          onClick={() =>
            onChange([
              ...rows,
              {
                key: crypto.randomUUID(),
                count: '1',
                weightKg: '',
                lengthCm: '',
                widthCm: '',
                heightCm: '',
              },
            ])
          }
        >
          {tr('박스 규격 추가')}
        </button>
        {rows.length > 0 && (
          <button
            type="button"
            className="btn small"
            disabled={!validTotals}
            onClick={() => onUseTotals(totalBoxes, totalWeight)}
          >
            {tr('합계를 총 물량에 반영')}
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <p className="help-text">
          {tr('규격 합계:')}
          {totalBoxes}
          {tr('박스 · 실중량')}
          {totalWeight}kg
        </p>
      )}
    </section>
  );
}
