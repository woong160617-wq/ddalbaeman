'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { FlightRow } from '@/domain/flights';
import type { FlightMaster } from '@/domain/tracking';
import { masterStages } from '@/domain/tracking';
import { localInput, toUtc } from '@/domain/orders';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { post, message } from '@/lib/api';
export function MasterForm({
  flight,
  onClose,
  onSaved,
}: {
  flight: FlightRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const { data, error } = useBillingResource<{
    master: FlightMaster | null;
  }>(`/api/flights/${flight.id}/master`);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="flight-dialog">
        <DialogTitle>
          {flight.code}
          {tr('· 마스터 트래킹')}
        </DialogTitle>
        <DialogDescription>
          {tr(
            '실제 확인한 운송 단계를 입력하면 연결된 모든 오더에 반영됩니다. 출발 이후 단계는 항편 접수도 종료합니다.',
          )}
        </DialogDescription>
        <Feedback error={tr(error)} />
        {data ? (
          <MasterFields
            flight={flight}
            master={data.master}
            onSaved={onSaved}
          />
        ) : (
          <p>{tr('마스터 정보를 불러오는 중…')}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
function MasterFields({
  flight,
  master,
  onSaved,
}: {
  flight: FlightRow;
  master: FlightMaster | null;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [values, setValues] = useState({
    masterNumber: master?.masterNumber || '',
    trackingUrl: master?.trackingUrl || '',
    stage: master?.stage || 'registered',
    occurredAt: localInput(new Date().toISOString(), flight.timezone),
    location: master?.location || flight.origin,
    note: '',
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post(`/api/flights/${flight.id}/master`, {
            ...values,
            occurredAt: toUtc(values.occurredAt, flight.timezone),
            flightRevision: flight.revision,
            revision: master?.revision || '',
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
          <Field label={tr('마스터 운송장 번호')}>
            <input
              required
              maxLength={40}
              value={values.masterNumber}
              onChange={(e) => set('masterNumber', e.target.value)}
            />
          </Field>
          <Field label={tr('실제 운송 단계')}>
            <Choice
              label={tr('운송 단계')}
              value={values.stage}
              items={masterStages}
              onChange={(v) => set('stage', v)}
            />
          </Field>
          <Field label={tr('실제 처리시간 · {0}', { '0': flight.timezone })}>
            <input
              required
              type="datetime-local"
              value={values.occurredAt}
              onChange={(e) => set('occurredAt', e.target.value)}
            />
          </Field>
          <Field label={tr('처리 위치')}>
            <input
              required
              maxLength={200}
              value={values.location}
              onChange={(e) => set('location', e.target.value)}
            />
          </Field>
        </div>
        <Field label={tr('운송사 조회 링크 (선택)')}>
          <input
            type="url"
            placeholder="https://…"
            maxLength={1000}
            value={values.trackingUrl}
            onChange={(e) => set('trackingUrl', e.target.value)}
          />
        </Field>
        <Field label={tr('처리 내용 (선택)')}>
          <textarea
            maxLength={1000}
            value={values.note}
            onChange={(e) => set('note', e.target.value)}
          />
        </Field>
        <p className="help-text">
          {tr(
            '항공사 자동 조회는 아직 연결되지 않았습니다. 입력한 마스터와 처리 이력을 공유합니다.',
          )}
        </p>
        <Feedback error={tr(error)} />
        <button className="btn primary" disabled={busy}>
          {busy ? tr('저장 중…') : tr('기록 · 연결 오더에 반영')}
        </button>
      </fieldset>
    </form>
  );
}
