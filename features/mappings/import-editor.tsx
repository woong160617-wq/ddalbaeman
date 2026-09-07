'use client';
import { useState } from 'react';
import { bulkColumns } from '@/domain/bulk';
import type { ImportSpec, WorkbookInspection } from '@/domain/mappings/types';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Choice, Feedback } from '@/components/shared/controls';
import { api, message } from '@/lib/api';
export function ImportEditor({
  spec,
  onChange,
  file,
}: {
  spec: ImportSpec;
  onChange: (s: ImportSpec) => void;
  file: File | null;
}) {
  const { t: tr } = useAppLocale(),
    [inspection, setInspection] = useState<WorkbookInspection | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function inspect() {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const f = new FormData();
      f.append('file', file);
      f.append('sheetName', spec.sheetName);
      f.append('headerRow', String(spec.headerRow));
      const r = await api<WorkbookInspection>('/api/mappings/inspect', {
        method: 'POST',
        body: f,
      });
      setInspection(r);
      onChange({
        ...spec,
        sheetName: r.sheetName,
        headers: r.headers,
        columns: spec.columns.map((c) => ({
          ...c,
          index: c.index < r.headers.length ? c.index : -1,
        })),
      });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p>
        {tr(
          '파일의 열 제목을 확인하고 접수 항목에 연결하세요. 전화번호는 텍스트 셀이어야 합니다.',
        )}
      </p>
      <div className="cost-grid">
        <Field
          label={tr('원본 시트 이름')}
          hint={tr('비워 두면 첫 시트를 검사합니다.')}
        >
          <input
            value={spec.sheetName}
            maxLength={31}
            onChange={(e) => onChange({ ...spec, sheetName: e.target.value })}
          />
        </Field>
        <Field label={tr('제목 행')}>
          <input
            type="number"
            min={1}
            max={30}
            value={spec.headerRow}
            onChange={(e) =>
              onChange({ ...spec, headerRow: Number(e.target.value) })
            }
          />
        </Field>
        <button
          type="button"
          className="btn"
          disabled={!file || busy}
          onClick={() => void inspect()}
        >
          {tr('파일 열 검사')}
        </button>
        <Choice
          label={tr('시간 해석')}
          value={spec.timeMode}
          onChange={(v) =>
            onChange({ ...spec, timeMode: v as ImportSpec['timeMode'] })
          }
          items={[
            { value: 'iso', label: '시간대 포함 ISO 시간' },
            { value: 'local', label: '현지 시간 텍스트' },
          ]}
        />
        <Choice
          label={tr('현지 시간대')}
          value={spec.timezone}
          onChange={(v) =>
            onChange({ ...spec, timezone: v as ImportSpec['timezone'] })
          }
          items={['Asia/Seoul', 'Asia/Shanghai', 'Asia/Ho_Chi_Minh'].map(
            (v) => ({ value: v, label: v }),
          )}
        />
      </div>
      <p className="help-text">
        {tr(
          '현지 시간은 YYYY-MM-DD HH:mm, ISO 시간은 2026-09-07T08:00:00+08:00처럼 입력하세요. 엑셀 날짜 숫자는 변환하지 않습니다.',
        )}
      </p>
      <Feedback error={tr(error)} />
      {inspection && (
        <details open>
          <summary>
            {tr('원본 미리보기')} · {inspection.count}
            {tr('건')}
          </summary>
          <p>{inspection.sheets.join(' · ')}</p>
          <div className="packing-scroll">
            <table>
              <thead>
                <tr>
                  {inspection.headers.map((h, i) => (
                    <th key={i}>
                      {i + 1}. {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inspection.samples.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j}>{String(c)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <div className="packing-scroll">
        <table>
          <thead>
            <tr>
              <th>{tr('접수 항목')}</th>
              <th>{tr('원본 열')}</th>
              <th>{tr('고정값')}</th>
            </tr>
          </thead>
          <tbody>
            {bulkColumns.map((label, i) => (
              <tr key={label}>
                <td>
                  {label}
                  {i < 11 ? ' *' : ''}
                </td>
                <td>
                  <select
                    aria-label={label}
                    value={spec.columns[i].index}
                    onChange={(e) =>
                      onChange({
                        ...spec,
                        columns: spec.columns.map((c, j) =>
                          j === i ? { ...c, index: Number(e.target.value) } : c,
                        ),
                      })
                    }
                  >
                    <option value={-1}>{tr('고정값 / 빈 값')}</option>
                    {spec.headers.map((h, j) => (
                      <option key={j} value={j}>
                        {j + 1}. {h}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    aria-label={tr('고정값') + ' ' + label}
                    disabled={spec.columns[i].index >= 0}
                    maxLength={1000}
                    value={spec.columns[i].constant}
                    onChange={(e) =>
                      onChange({
                        ...spec,
                        columns: spec.columns.map((c, j) =>
                          j === i ? { ...c, constant: e.target.value } : c,
                        ),
                      })
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
