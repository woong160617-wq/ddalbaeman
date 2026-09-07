'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Field, Choice, Feedback } from '@/components/shared/controls';
import type { FlightRow } from '@/domain/flights';
import { flightStatuses, flightZones } from '@/domain/flights';
import type { Hub } from '@/domain/types';
import { localInput, toUtc } from '@/domain/orders';
import { post, patch, message } from '@/lib/api';
export function FlightForm({
  flight,
  hubs,
  onClose,
  onSaved,
}: {
  flight?: FlightRow;
  hubs: Hub[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [values, setValues] = useState(() => ({
    code: flight?.code || '',
    airline: flight?.airline || '',
    origin: flight?.origin || '',
    destination: flight?.destination || '',
    hubId: flight?.hubId || hubs.find((h) => h.active)?.id || '',
    timezone: flight?.timezone || 'Asia/Seoul',
    status: flight?.status || 'open',
    note: flight?.note || '',
    departureAt: flight ? localInput(flight.departureAt, flight.timezone) : '',
    arrivalAt: flight ? localInput(flight.arrivalAt, flight.timezone) : '',
    cutoffAt: flight ? localInput(flight.cutoffAt, flight.timezone) : '',
  }));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="flight-dialog">
        <DialogTitle>{flight ? tr('항편 수정') : tr('항편 추가')}</DialogTitle>
        <DialogDescription>
          {tr(
            '모든 시간은 선택한 시간대 기준입니다. 마감 변경은 진행 중인 연결 오더에 함께 적용됩니다.',
          )}
        </DialogDescription>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              const body = {
                ...values,
                requestId,
                revision: flight?.revision,
                departureAt: toUtc(values.departureAt, values.timezone),
                arrivalAt: toUtc(values.arrivalAt, values.timezone),
                cutoffAt: toUtc(values.cutoffAt, values.timezone),
              };
              if (flight) await patch(`/api/flights/${flight.id}`, body);
              else await post('/api/flights', body);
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
              <Field label={tr('항편명')}>
                <input
                  required
                  maxLength={30}
                  placeholder="KE123"
                  value={values.code}
                  onChange={(e) => set('code', e.target.value.toUpperCase())}
                />
              </Field>
              <Field label={tr('항공사')}>
                <input
                  required
                  maxLength={100}
                  value={values.airline}
                  onChange={(e) => set('airline', e.target.value)}
                />
              </Field>
              <Field label={tr('출발 공항 코드')}>
                <input
                  required
                  maxLength={3}
                  pattern="[A-Za-z]{3}"
                  placeholder="ICN"
                  value={values.origin}
                  onChange={(e) => set('origin', e.target.value.toUpperCase())}
                />
              </Field>
              <Field label={tr('도착 공항 코드')}>
                <input
                  required
                  maxLength={3}
                  pattern="[A-Za-z]{3}"
                  placeholder="PVG"
                  value={values.destination}
                  onChange={(e) =>
                    set('destination', e.target.value.toUpperCase())
                  }
                />
              </Field>
              <Field label={tr('연결 입고지')}>
                <Choice
                  label={tr('항편 입고지')}
                  value={values.hubId}
                  onChange={(v) => set('hubId', v)}
                  items={hubs
                    .filter((h) => h.active || h.id === flight?.hubId)
                    .map((h) => ({ value: h.id, label: h.name }))}
                />
              </Field>
              <Field label={tr('입력 시간대')}>
                <Choice
                  label={tr('항편 시간대')}
                  value={values.timezone}
                  onChange={(zone) => {
                    setValues((v) => ({
                      ...v,
                      timezone: zone,
                      ...Object.fromEntries(
                        ['cutoffAt', 'departureAt', 'arrivalAt'].map((k) => [
                          k,
                          v[k as keyof typeof v]
                            ? localInput(
                                toUtc(v[k as keyof typeof v], v.timezone),
                                zone,
                              )
                            : '',
                        ]),
                      ),
                    }));
                  }}
                  items={flightZones}
                />
              </Field>
              {(
                [
                  ['cutoffAt', tr('입고 마감')],
                  ['departureAt', tr('출발')],
                  ['arrivalAt', tr('도착')],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={tr('{0} 일시', { '0': label })}>
                  <input
                    required
                    type="datetime-local"
                    value={values[k]}
                    onChange={(e) => set(k, e.target.value)}
                  />
                </Field>
              ))}
              <Field label={tr('접수·운항 상태')}>
                <Choice
                  label={tr('항편 상태')}
                  value={values.status}
                  onChange={(v) => set('status', v)}
                  items={flightStatuses}
                />
              </Field>
            </div>
            <Field label={tr('공유 안내')}>
              <textarea
                rows={2}
                maxLength={1000}
                value={values.note}
                onChange={(e) => set('note', e.target.value)}
              />
            </Field>
            <Feedback error={tr(error)} />
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={onClose}>
                {tr('닫기')}
              </button>
              <button className="btn primary">
                {busy ? tr('저장 중…') : tr('항편 저장')}
              </button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
