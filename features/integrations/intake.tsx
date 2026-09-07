'use client';
import { useState } from 'react';
import type {
  ExternalInput,
  IntegrationProvider,
} from '@/domain/integrations/types';
import { externalStageLabel } from '@/domain/integrations/types';
import { useAppLocale } from '@/features/i18n/provider';
import { Field, Choice, Feedback } from '@/components/shared/controls';
import { api, post, message } from '@/lib/api';
interface Result {
  index: number;
  id: string;
  status: string;
  duplicate: boolean;
  error: string;
}
interface Preview {
  filename: string;
  providerRevision: string;
  rows: {
    rowNumber: number;
    input: ExternalInput | null;
    stage: string;
    error: string;
  }[];
}
export function EventIntake({
  provider,
  onUpdated,
}: {
  provider: IntegrationProvider;
  onUpdated: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [form, setForm] = useState<ExternalInput>({
      externalId: '',
      refType: 'order',
      reference: '',
      code: provider.codes[0]?.code || '',
      occurredAt: '',
      location: '',
      note: '',
    }),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState<Preview | null>(null),
    [results, setResults] = useState<{ row: number; result: Result }[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const base = { providerId: provider.id, providerRevision: provider.revision };
  return (
    <div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          setResults([]);
          try {
            const r = await post<{ results: Result[] }>(
              '/api/integrations/events',
              { ...base, source: 'manual', rows: [form] },
            );
            setResults(r.results.map((result) => ({ row: 1, result })));
            onUpdated();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy || !provider.active}>
          <legend>{tr('운송 이벤트 수동 등록')}</legend>
          <div className="cost-grid">
            <Field label={tr('이벤트 ID')}>
              <input
                required
                maxLength={100}
                value={form.externalId}
                onChange={(e) =>
                  setForm({ ...form, externalId: e.target.value })
                }
              />
            </Field>
            <Choice
              label={tr('연결 종류')}
              value={form.refType}
              onChange={(v) =>
                setForm({ ...form, refType: v as ExternalInput['refType'] })
              }
              items={[
                { value: 'order', label: '개별 운송장' },
                { value: 'master', label: '마스터' },
              ]}
            />
            <Field label={tr('운송장·마스터 번호')}>
              <input
                required
                maxLength={100}
                value={form.reference}
                onChange={(e) =>
                  setForm({ ...form, reference: e.target.value })
                }
              />
            </Field>
            <Choice
              label={tr('운송사 코드')}
              value={form.code}
              onChange={(v) => setForm({ ...form, code: v })}
              items={provider.codes.map((c) => ({
                value: c.code,
                label: c.code + ' · ' + tr(externalStageLabel(c.stage)),
              }))}
            />
            <Field label={tr('발생시간 ISO')} hint="2026-09-06T08:00:00+08:00">
              <input
                required
                maxLength={40}
                value={form.occurredAt}
                onChange={(e) =>
                  setForm({ ...form, occurredAt: e.target.value })
                }
              />
            </Field>
            <Field label={tr('위치')}>
              <input
                maxLength={100}
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </Field>
            <Field label={tr('업체에 표시할 안내')}>
              <input
                maxLength={300}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </Field>
          </div>
          <button className="btn primary">
            {tr('검사 · 반영 대기열 등록')}
          </button>
        </fieldset>
      </form>
      <fieldset disabled={busy || !provider.active}>
        <legend>{tr('운송 이벤트 엑셀 등록')}</legend>
        <p>
          {tr(
            '전용 양식으로 최대 100행을 검사하고 정상 행을 등록합니다. 등록 후 반영 대기열에서 연결 결과를 확인하세요.',
          )}
        </p>
        <a className="btn" href="/api/integrations/files" download>
          {tr('운송 이벤트 양식')}
        </a>
        <Field label={tr('엑셀 파일')}>
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setPreview(null);
              setResults([]);
            }}
          />
        </Field>
        <button
          className="btn"
          type="button"
          disabled={!file || busy}
          onClick={async () => {
            if (!file) return;
            setBusy(true);
            setError('');
            setPreview(null);
            try {
              const f = new FormData();
              f.append('file', file);
              f.append('providerId', provider.id);
              f.append('providerRevision', provider.revision);
              setPreview(
                await api<Preview>('/api/integrations/files', {
                  method: 'POST',
                  body: f,
                }),
              );
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {tr('파일 오류 미리보기')}
        </button>
        {preview && (
          <>
            <div className="packing-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      '행',
                      '이벤트 ID',
                      '운송장·마스터 번호',
                      '표시 단계',
                      '오류',
                    ].map((v) => (
                      <th key={v}>{tr(v)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td>{r.rowNumber}</td>
                      <td>{r.input?.externalId}</td>
                      <td>{r.input?.reference}</td>
                      <td>{tr(externalStageLabel(r.stage))}</td>
                      <td>{tr(r.error)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="btn primary"
              disabled={!preview.rows.some((r) => r.input)}
              onClick={async () => {
                const rows = preview.rows.filter((r) => r.input);
                setBusy(true);
                setError('');
                setResults([]);
                try {
                  for (let i = 0; i < rows.length; i += 10) {
                    const part = rows.slice(i, i + 10),
                      r = await post<{ results: Result[] }>(
                        '/api/integrations/events',
                        {
                          ...base,
                          providerRevision: preview.providerRevision,
                          source: 'file',
                          filename: preview.filename,
                          rows: part.map((r) => r.input),
                        },
                      );
                    setResults((old) => [
                      ...old,
                      ...r.results.map((result) => ({
                        row: part[result.index].rowNumber,
                        result,
                      })),
                    ]);
                  }
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                  onUpdated();
                }
              }}
            >
              {tr('정상 행 대기열 등록')} ·{' '}
              {preview.rows.filter((r) => r.input).length}
            </button>
          </>
        )}
      </fieldset>
      <Feedback error={tr(error)} />
      {results.length > 0 && (
        <div>
          <h3>{tr('등록 결과')}</h3>
          {results.map((r, i) => (
            <p key={i}>
              {r.row}
              {tr('행')} ·{' '}
              {tr(
                r.result.error ||
                  (r.result.duplicate
                    ? '기존 이벤트 · 중복 등록 생략'
                    : '반영 대기열 등록됨'),
              )}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
