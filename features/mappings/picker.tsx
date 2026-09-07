'use client';
import { useState } from 'react';
import { bulkColumns } from '@/domain/bulk';
import {
  exportFields,
  type MappingProfile,
  type MappingKind,
  type ImportSpec,
  type ExportSpec,
} from '@/domain/mappings/types';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { ImportEditor } from './import-editor';
import { ExportEditor } from './export-editor';
import { MappingSummary } from './summary';
const initialImport: ImportSpec = {
  sheetName: '',
  headerRow: 1,
  headers: [],
  columns: bulkColumns.map(() => ({ index: -1, constant: '' })),
  timeMode: 'iso',
  timezone: 'Asia/Shanghai',
};
export function MappingPicker({
  kind,
  ownerId = '',
  file = null,
  value,
  onChange,
  disabled = false,
}: {
  kind: MappingKind;
  ownerId?: string;
  file?: File | null;
  value: MappingProfile | null;
  onChange: (v: MappingProfile | null) => void;
  disabled?: boolean;
}) {
  const { t: tr } = useAppLocale(),
    [page, setPage] = useState(0),
    [editing, setEditing] = useState<MappingProfile | null>(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const url =
    '/api/mappings?kind=' +
    kind +
    '&ownerId=' +
    encodeURIComponent(ownerId) +
    '&page=' +
    page;
  const {
    data,
    error: loadError,
    refresh,
  } = useBillingResource<{ rows: MappingProfile[] }>(url);
  const [historyId, setHistoryId] = useState(''),
    [historyPage, setHistoryPage] = useState(0);
  const history = useBillingResource<{
    rows: { id: string; reason: string; createdAt: string; snapshot: string }[];
  }>(
    historyId
      ? '/api/mappings/history?kind=' +
          kind +
          '&ownerId=' +
          encodeURIComponent(ownerId) +
          '&id=' +
          historyId +
          '&page=' +
          historyPage
      : null,
  );
  function fresh() {
    setEditing({
      id: crypto.randomUUID(),
      ownerId,
      kind,
      name: '',
      revision: '',
      active: 1,
      updatedAt: '',
      actorName: '',
      spec:
        kind === 'order_import'
          ? structuredClone(initialImport)
          : {
              columns: exportFields.map((header, index) => ({ index, header })),
            },
    });
    setReason('');
    setError('');
  }
  return (
    <fieldset disabled={disabled || busy} className="mapping-panel">
      <legend>
        {tr(kind === 'order_import' ? '업체별 접수 양식' : '콘솔사 출력 양식')}
      </legend>
      <Feedback error={tr(error || loadError)} />
      <div className="button-row">
        <select
          aria-label={tr('저장한 양식')}
          value={value?.id || ''}
          onChange={(e) =>
            onChange(data?.rows.find((r) => r.id === e.target.value) || null)
          }
        >
          <option value="">{tr('기본 전용 양식')}</option>
          {value && !data?.rows.some((r) => r.id === value.id) && (
            <option value={value.id}>{value.name}</option>
          )}
          {data?.rows.map((r) => (
            <option value={r.id} key={r.id} disabled={!r.active}>
              {r.name}
              {!r.active ? ' · ' + tr('중지') : ''}
            </option>
          ))}
        </select>
        <button type="button" className="btn" onClick={fresh}>
          {tr('새 양식')}
        </button>
        {value && (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setEditing(structuredClone(value));
                setReason('');
              }}
            >
              {tr('양식 수정')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setHistoryId(value.id);
                setHistoryPage(0);
              }}
            >
              {tr('변경 이력')}
            </button>
          </>
        )}
      </div>
      <div className="button-row">
        <button
          className="text-button"
          type="button"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="text-button"
          type="button"
          disabled={(data?.rows.length || 0) < 30}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
      {value && (
        <details>
          <summary>
            {value.name} · {tr('적용할 열 연결')}
          </summary>
          <p>
            {tr('양식 버전')} {value.revision}
          </p>
          {kind === 'order_import' ? (
            <p>
              {(value.spec as ImportSpec).sheetName} ·{' '}
              {(value.spec as ImportSpec).headerRow}
              {tr('행')} · {(value.spec as ImportSpec).timezone}
            </p>
          ) : null}
          <ol>
            {value.spec.columns.map((c, i) => (
              <li key={i}>
                {'header' in c
                  ? c.header + ' ← ' + exportFields[c.index]
                  : bulkColumns[i] +
                    ' ← ' +
                    (c.index < 0
                      ? c.constant
                      : (value.spec as ImportSpec).headers[c.index])}
              </li>
            ))}
          </ol>
        </details>
      )}
      {editing && (
        <div className="packing-preview">
          <Field label={tr('양식 이름 / 업체 이름')}>
            <input
              maxLength={100}
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </Field>
          {kind === 'order_import' ? (
            <ImportEditor
              spec={editing.spec as ImportSpec}
              file={file}
              onChange={(spec) => setEditing({ ...editing, spec })}
            />
          ) : (
            <ExportEditor
              spec={editing.spec as ExportSpec}
              onChange={(spec) => setEditing({ ...editing, spec })}
            />
          )}
          <Field label={tr('변경 사유')}>
            <input
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <label>
            <input
              type="checkbox"
              checked={!!editing.active}
              onChange={(e) =>
                setEditing({ ...editing, active: e.target.checked ? 1 : 0 })
              }
            />
            {tr('사용')}
          </label>
          <div className="button-row">
            <button
              className="btn primary"
              type="button"
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  const saved = await post<MappingProfile>('/api/mappings', {
                    ...editing,
                    active: !!editing.active,
                    reason,
                  });
                  onChange(saved.active ? saved : null);
                  setEditing(null);
                  void refresh();
                  if (historyId) void history.refresh();
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tr('양식 저장')}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => setEditing(null)}
            >
              {tr('닫기')}
            </button>
          </div>
        </div>
      )}
      {historyId && (
        <div>
          <h3>{tr('양식 변경 이력')}</h3>
          <Feedback error={tr(history.error)} />
          {history.data?.rows.map((r) => (
            <details key={r.id}>
              <summary>
                {r.createdAt} · {r.reason}
              </summary>
              <MappingSummary snapshot={r.snapshot} />
            </details>
          ))}
          <div className="button-row">
            <button
              type="button"
              className="btn"
              disabled={!historyPage}
              onClick={() => setHistoryPage(historyPage - 1)}
            >
              {tr('이전')}
            </button>
            <button
              type="button"
              className="btn"
              disabled={(history.data?.rows.length || 0) < 30}
              onClick={() => setHistoryPage(historyPage + 1)}
            >
              {tr('다음')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setHistoryId('')}
            >
              {tr('닫기')}
            </button>
          </div>
        </div>
      )}
    </fieldset>
  );
}
