'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { WeightAssessment, BoxMeasurement } from '@/domain/weights/types';
import { weightBasisText } from '@/domain/weights/presentation';
import { formatTime } from '@/domain/orders';
export function WeightSummary({ weight }: { weight?: WeightAssessment }) {
  const { t: tr, locale } = useAppLocale();
  if (!weight) return null;
  return (
    <small className="weight-summary">
      {tr(weightBasisText(weight))}
      <br />
      {weight.policyName}
      {tr('· 접수 기준')}
      {formatTime(weight.pricedAt, undefined, locale)}
      {tr('(한국시간)')}
    </small>
  );
}
export function MeasurementSummary({ rows }: { rows?: BoxMeasurement[] }) {
  const { t: tr } = useAppLocale();
  if (!rows?.length) return null;
  return (
    <details className="measurement-summary">
      <summary>
        {tr('접수 시 박스 규격')}
        {rows.length}
        {tr('종 보기')}
      </summary>
      <ul>
        {rows.map((r, i) => (
          <li key={i}>
            {tr('규격')}
            {i + 1}: {r.lengthCm} × {r.widthCm} × {r.heightCm}
            {tr('cm · 1개')} {r.weightKg}kg · {r.count}
            {tr('박스')}
          </li>
        ))}
      </ul>
      <p>
        {tr(
          '접수 당시 운임 산출 근거입니다. 이후 패킹리스트 수정으로 바뀌지 않습니다.',
        )}
      </p>
    </details>
  );
}
