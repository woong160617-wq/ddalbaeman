'use client';
import { useState } from 'react';
import {
  externalStages,
  type IntegrationProvider,
} from '@/domain/integrations/types';
import { useAppLocale } from '@/features/i18n/provider';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
export function ProviderForm({
  initial,
  onDone,
}: {
  initial: IntegrationProvider | null;
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [p, setP] = useState<IntegrationProvider>(
      () =>
        initial || {
          id: crypto.randomUUID(),
          name: '',
          kind: 'airline',
          adapter: 'manual_file_v1',
          codes: externalStages.map((s) => ({
            code: s.value.toUpperCase(),
            stage: s.value,
          })),
          revision: '',
          active: 1,
          updatedAt: '',
        },
    ),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post('/api/integrations', { ...p, active: !!p.active, reason });
          onDone();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <legend>{tr('운송사 자료 설정')}</legend>
        <div className="cost-grid">
          <Field label={tr('운송사 이름')}>
            <input
              required
              maxLength={100}
              value={p.name}
              onChange={(e) => setP({ ...p, name: e.target.value })}
            />
          </Field>
          <Choice
            label={tr('운송사 종류')}
            value={p.kind}
            onChange={(v) =>
              setP({ ...p, kind: v as IntegrationProvider['kind'] })
            }
            items={[
              { value: 'airline', label: '항공사' },
              { value: 'delivery', label: '현지 배송사' },
              { value: 'consol', label: '콘솔사·포워더' },
            ]}
          />
        </div>
        <p>
          {tr(
            '운송사가 제공하는 상태 코드를 아래 단계에 연결하세요. API 키나 비밀번호는 입력하지 않습니다.',
          )}
        </p>
        <div className="packing-scroll">
          <table>
            <thead>
              <tr>
                <th>{tr('운송사 코드')}</th>
                <th>{tr('표시 단계')}</th>
                <th>{tr('삭제')}</th>
              </tr>
            </thead>
            <tbody>
              {p.codes.map((c, i) => (
                <tr key={i}>
                  <td>
                    <input
                      required
                      aria-label={tr('운송사 코드')}
                      maxLength={40}
                      value={c.code}
                      onChange={(e) =>
                        setP({
                          ...p,
                          codes: p.codes.map((r, j) =>
                            j === i ? { ...r, code: e.target.value } : r,
                          ),
                        })
                      }
                    />
                  </td>
                  <td>
                    <select
                      aria-label={tr('표시 단계')}
                      value={c.stage}
                      onChange={(e) =>
                        setP({
                          ...p,
                          codes: p.codes.map((r, j) =>
                            j === i
                              ? {
                                  ...r,
                                  stage: e.target.value as typeof r.stage,
                                }
                              : r,
                          ),
                        })
                      }
                    >
                      {externalStages.map((s) => (
                        <option key={s.value} value={s.value}>
                          {tr(s.label)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      className="btn"
                      type="button"
                      onClick={() =>
                        setP({ ...p, codes: p.codes.filter((_, j) => i !== j) })
                      }
                    >
                      {tr('제거')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          className="btn"
          type="button"
          disabled={p.codes.length >= 50}
          onClick={() =>
            setP({
              ...p,
              codes: [...p.codes, { code: '', stage: 'exception' }],
            })
          }
        >
          {tr('상태 코드 추가')}
        </button>
        <label>
          <input
            type="checkbox"
            checked={!!p.active}
            onChange={(e) => setP({ ...p, active: e.target.checked ? 1 : 0 })}
          />
          {tr('사용')}
        </label>
        <Field label={tr('변경 사유')}>
          <input
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <Feedback error={tr(error)} />
        <div className="button-row">
          <button className="btn primary">{tr('운송사 설정 저장')}</button>
          <button className="btn" type="button" onClick={onDone}>
            {tr('닫기')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
