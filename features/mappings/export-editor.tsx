'use client';
import { exportFields, type ExportSpec } from '@/domain/mappings/types';
import { useAppLocale } from '@/features/i18n/provider';
export function ExportEditor({
  spec,
  onChange,
}: {
  spec: ExportSpec;
  onChange: (s: ExportSpec) => void;
}) {
  const { t: tr } = useAppLocale();
  function move(i: number, delta: number) {
    const columns = [...spec.columns];
    [columns[i], columns[i + delta]] = [columns[i + delta], columns[i]];
    onChange({ columns });
  }
  return (
    <div>
      <p>
        {tr(
          '기본 취합 시트에 업체 지정 품목 시트를 추가합니다. 품목당 한 행이며 박스 중량과 합계는 기본 시트를 사용하세요.',
        )}
      </p>
      <div className="packing-scroll">
        <table>
          <thead>
            <tr>
              <th>{tr('원본 항목')}</th>
              <th>{tr('출력 제목')}</th>
              <th>{tr('순서')}</th>
            </tr>
          </thead>
          <tbody>
            {spec.columns.map((c, i) => (
              <tr key={i}>
                <td>
                  <select
                    aria-label={tr('원본 항목')}
                    value={c.index}
                    onChange={(e) =>
                      onChange({
                        columns: spec.columns.map((v, j) =>
                          j === i ? { ...v, index: Number(e.target.value) } : v,
                        ),
                      })
                    }
                  >
                    {exportFields.map((v, j) => (
                      <option key={j} value={j}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    aria-label={tr('출력 제목')}
                    maxLength={100}
                    value={c.header}
                    onChange={(e) =>
                      onChange({
                        columns: spec.columns.map((v, j) =>
                          j === i ? { ...v, header: e.target.value } : v,
                        ),
                      })
                    }
                  />
                </td>
                <td>
                  <div className="button-row">
                    <button
                      className="btn"
                      type="button"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={tr('위로')}
                    >
                      ↑
                    </button>
                    <button
                      className="btn"
                      type="button"
                      disabled={i === spec.columns.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={tr('아래로')}
                    >
                      ↓
                    </button>
                    <button
                      className="btn"
                      type="button"
                      onClick={() =>
                        onChange({
                          columns: spec.columns.filter((_, j) => j !== i),
                        })
                      }
                    >
                      {tr('제거')}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="btn"
        type="button"
        disabled={spec.columns.length >= 15}
        onClick={() =>
          onChange({ columns: [...spec.columns, { index: 0, header: '' }] })
        }
      >
        {tr('출력 열 추가')}
      </button>
    </div>
  );
}
