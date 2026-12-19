'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import type { Hub, Partner } from '@/domain/types';
import { place } from '@/domain/dispatch';
import { PlaceField } from './place-field';
export function PartnerForm({
  partner,
  kind,
  hubs,
  onClose,
  onSaved,
}: {
  partner: Partner | null;
  kind: 'merchant' | 'driver';
  hubs: Hub[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale();
  const [form, setForm] = useState({
      kind,
      name: partner?.name || '',
      phone: partner?.phone || '',
      address: partner?.address || '',
      area: partner?.area || '',
      place: place(partner?.lat, partner?.lon),
      hubId: partner?.hubId || hubs.find((h) => h.active)?.id || '',
      vehicle: partner?.vehicle || '',
      capacity: partner?.capacity || 100,
      available: partner?.available !== 0,
      active: partner?.active !== 0,
    }),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const isDriver = kind === 'driver';
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent style={{ maxWidth: 580 }}>
        <DialogTitle>
          {isDriver ? tr('기사') : tr('출고 업체')}{' '}
          {partner ? tr('수정') : tr('등록')}
        </DialogTitle>
        <DialogDescription>
          {isDriver
            ? tr(
                '같은 입고지의 오더만 배차됩니다. 적재량은 진행 중인 박스를 합산합니다.',
              )
            : tr('기본 픽업 주소와 연락처가 새 오더에 자동 입력됩니다.')}
        </DialogDescription>
        <Feedback error={tr(error)} />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const { place: spot, ...fields } = form;
              await post('/api/directory/partners', {
                ...fields,
                lat: spot?.lat ?? null,
                lon: spot?.lon ?? null,
                ...(partner ? { id: partner.id } : {}),
              });
              await onSaved();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-grid">
            <Field label={isDriver ? tr('기사명 *') : tr('업체명 *')}>
              <input
                required
                value={form.name}
                maxLength={100}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={tr('연락처 *')}>
              <input
                required
                type="tel"
                value={form.phone}
                maxLength={30}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            {!isDriver && (
              <Field label={tr('기본 픽업 주소 *')}>
                <input
                  required
                  maxLength={400}
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </Field>
            )}
            {!isDriver && (
              <Field label={tr('픽업 동네')}>
                <input
                  maxLength={60}
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                />
                <small>
                  {tr(
                    '수락 전에 기사에게 보이는 동네 이름입니다. 상세 주소는 적지 마세요.',
                  )}
                </small>
              </Field>
            )}
            {!isDriver && (
              <Field label={tr('대략 위치')}>
                <PlaceField
                  value={form.place}
                  onChange={(spot) => setForm({ ...form, place: spot })}
                />
              </Field>
            )}
            <Field label={isDriver ? tr('지정 입고지 *') : tr('기본 입고지')}>
              <Choice
                value={form.hubId}
                onChange={(hubId) => setForm({ ...form, hubId })}
                label={tr('입고지')}
                items={hubs
                  .filter((h) => h.active)
                  .map((h) => ({ value: h.id, label: h.name }))}
              />
            </Field>
            {isDriver && (
              <>
                <Field label={tr('차종 · 차량번호')}>
                  <input
                    maxLength={100}
                    value={form.vehicle}
                    onChange={(e) =>
                      setForm({ ...form, vehicle: e.target.value })
                    }
                    placeholder={tr('1톤 탑차 / 12가 3456')}
                  />
                </Field>
                <Field label={tr('적재 가능 박스 *')}>
                  <input
                    type="number"
                    required
                    min={1}
                    max={3000}
                    value={form.capacity}
                    onChange={(e) =>
                      setForm({ ...form, capacity: Number(e.target.value) })
                    }
                  />
                </Field>
              </>
            )}
          </div>
          {isDriver && (
            <label className="check-label">
              <Switch
                checked={form.available}
                onCheckedChange={(available) => setForm({ ...form, available })}
              />
              {tr('운행 중 · 배차 가능')}
            </label>
          )}
          <label className="check-label">
            <Switch
              checked={form.active}
              onCheckedChange={(active) => setForm({ ...form, active })}
            />
            {tr('사용 중')}
          </label>
          <button className="btn primary w-full" disabled={busy}>
            {busy ? tr('저장 중…') : tr('저장')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
