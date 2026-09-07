'use client';
import type { MappingProfile, ImportSpec } from '@/domain/mappings/types';
import { exportFields } from '@/domain/mappings/types';
import { bulkColumns } from '@/domain/bulk';
import { useAppLocale } from '@/features/i18n/provider';
export function MappingSummary({ snapshot }: { snapshot: string }) {
  const { t: tr } = useAppLocale(),
    p = JSON.parse(snapshot) as MappingProfile;
  return (
    <div>
      <p>
        {p.name} · {p.actorName} · {tr(p.active ? '사용' : '중지')}
      </p>
      {p.kind === 'order_import' && (
        <p>
          {(p.spec as ImportSpec).sheetName} · {(p.spec as ImportSpec).timezone}
        </p>
      )}
      <ol>
        {p.spec.columns.map((c, i) => (
          <li key={i}>
            {'header' in c
              ? c.header + ' ← ' + exportFields[c.index]
              : bulkColumns[i] +
                ' ← ' +
                (c.index < 0
                  ? c.constant
                  : (p.spec as ImportSpec).headers[c.index])}
          </li>
        ))}
      </ol>
    </div>
  );
}
