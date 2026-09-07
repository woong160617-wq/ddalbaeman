'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { FlightRow } from '@/domain/flights';
import { alertTypes } from '@/domain/notices';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
export function AlertForm({
  flight,
  onClose,
  onSaved,
}: {
  flight: FlightRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [type, setType] = useState('delay'),
    [severity, setSeverity] = useState('warning'),
    [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="flight-dialog">
        <DialogTitle>
          {flight.code}
          {tr('· 특이사항 공문')}
        </DialogTitle>
        <DialogDescription>
          {tr(
            '등록과 동시에 해당 항편에 취소되지 않은 오더가 있는 업체의 앱·웹 공문함으로 발행합니다.',
          )}
        </DialogDescription>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await post(`/api/flights/${flight.id}/alerts`, {
                requestId,
                type,
                severity,
                title,
                body,
              });
              onSaved();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <div className="form-grid">
              <Field label={tr('특이사항 종류')}>
                <Choice
                  label={tr('종류')}
                  value={type}
                  onChange={setType}
                  items={alertTypes}
                />
              </Field>
              <Field label={tr('경고 수준')}>
                <Choice
                  label={tr('경고 수준')}
                  value={severity}
                  onChange={setSeverity}
                  items={[
                    { value: 'warning', label: tr('주의') },
                    { value: 'critical', label: tr('긴급') },
                  ]}
                />
              </Field>
            </div>
            <Field label={tr('공문 제목')}>
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            <Field label={tr('업체에 안내할 내용')}>
              <textarea
                required
                rows={7}
                maxLength={4000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={tr(
                  '상황, 예상 영향, 업체가 해야 할 일, 다음 안내 예정 등을 입력하세요.',
                )}
              />
            </Field>
            <p className="help-text">
              {tr(
                '발행된 공문은 보존됩니다. 해결 안내는 특이 항편 경고 메뉴에서 추가 발행하세요.',
              )}
            </p>
            <Feedback error={tr(error)} />
            <button className="btn primary" disabled={busy}>
              {busy ? tr('발행 중…') : tr('경고 등록 · 업체별 공문 발행')}
            </button>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
