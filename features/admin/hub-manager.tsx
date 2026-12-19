'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Plus, MapPin, Phone, Pencil, Clock3 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Choice, Empty, Field, Feedback } from '@/components/shared/controls';
import type { Hub, Workspace } from '@/domain/types';
import { post, message } from '@/lib/api';
import { place } from '@/domain/dispatch';
import { PlaceField } from './place-field';
export function HubManager({
  data,
  onUpdated,
}: {
  data: Workspace;
  onUpdated: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale();
  const [editing, setEditing] = useState<Hub | null | undefined>(undefined);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('입고지 관리')}</p>
          <h1>{tr('입고지 관리')}</h1>
          <p>
            {tr('특송회사별 입고 주소, 마감시간과 기사 목적지를 관리하세요.')}
          </p>
        </div>
        <button className="btn primary" onClick={() => setEditing(null)}>
          <Plus size={17} />
          {tr('입고지 등록')}
        </button>
      </div>
      <div className="directory-cards">
        {data.hubs.map((h) => (
          <article className="panel hub-card" key={h.id}>
            <div className="flex justify-between">
              <div className="directory-icon">
                <MapPin size={23} />
              </div>
              <span className={`badge ${h.active ? 'green' : 'gray'}`}>
                {h.active ? tr('운영 중') : tr('사용 중지')}
              </span>
            </div>
            <small className="eyebrow">
              {h.company} ·{' '}
              {h.kind === 'home'
                ? tr('가정집')
                : h.kind === 'space'
                  ? tr('공유 공간')
                  : tr('일반 창고')}
            </small>
            <h2>{h.name}</h2>
            <p>
              <MapPin size={15} />
              {h.address}
            </p>
            <p>
              <Phone size={15} />
              <a href={`tel:${h.phone}`}>{h.phone}</a>
            </p>
            <div className="cutoff-row">
              <span>
                <Clock3 size={16} />
                {tr('기본 마감')}
              </span>
              <strong>{h.cutoff}</strong>
              <small>
                {h.timezone === 'Asia/Shanghai' ? tr('중국') : tr('한국')}
                {tr('시간')}
              </small>
            </div>
            <div className="flex justify-between items-center">
              <span className="muted text-sm">
                {tr('지정 기사')}{' '}
                {
                  data.partners.filter(
                    (p) => p.kind === 'driver' && p.hubId === h.id && p.active,
                  ).length
                }
                {tr('명')}
              </span>
              {h.sharing ? (
                <span>{tr('공유 집하지 관리')}</span>
              ) : (
                <button className="btn small" onClick={() => setEditing(h)}>
                  <Pencil size={14} />
                  {tr('수정')}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!data.hubs.length && (
        <section className="panel">
          <Empty
            title={tr('첫 입고지를 등록하세요')}
            description={tr(
              '특송회사와 창고 주소를 등록하면 기사에게 목적지를 지정할 수 있습니다.',
            )}
          />
        </section>
      )}
      {editing !== undefined && (
        <HubForm
          hub={editing}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined);
            await onUpdated();
          }}
        />
      )}
    </>
  );
}
export function HubForm({
  hub,
  onClose,
  onSaved,
}: {
  hub: Hub | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale();
  const [form, setForm] = useState({
      name: hub?.name || '',
      company: hub?.company || '',
      kind: hub?.kind || 'warehouse',
      address: hub?.address || '',
      phone: hub?.phone || '',
      cutoff: hub?.cutoff || '22:00',
      timezone: hub?.timezone || 'Asia/Seoul',
      active: hub?.active !== 0,
    }),
    [spot, setSpot] = useState(() => place(hub?.lat, hub?.lon)),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent style={{ maxWidth: 580 }}>
        <DialogTitle>{hub ? tr('입고지 수정') : tr('새 입고지')}</DialogTitle>
        <DialogDescription>
          {tr(
            '기본 마감시간은 신규 오더에 적용됩니다. 기존 오더 시간은 개별 변경하세요.',
          )}
        </DialogDescription>
        <Feedback error={tr(error)} />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await post('/api/directory/hubs', {
                ...form,
                lat: spot?.lat ?? null,
                lon: spot?.lon ?? null,
                ...(hub ? { id: hub.id } : {}),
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
            {[
              ['name', tr('입고지명')],
              ['company', tr('운영자 공개 이름')],
              ['address', tr('입고 주소')],
              ['phone', tr('담당 연락처')],
            ].map(([key, label]) => (
              <Field key={key} label={label + ' *'}>
                <input
                  required
                  maxLength={key === 'address' ? 400 : 100}
                  value={String(form[key as keyof typeof form])}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </Field>
            ))}
            <Field label={tr('집하지 유형')}>
              <Choice
                value={form.kind}
                label={tr('집하지 유형')}
                onChange={(kind) =>
                  setForm({ ...form, kind: kind as NonNullable<Hub['kind']> })
                }
                items={[
                  { value: 'warehouse', label: tr('일반 창고') },
                  { value: 'space', label: tr('공유 공간') },
                  { value: 'home', label: tr('가정집') },
                ]}
              />
            </Field>
            <p className="help-text">
              {tr(
                '공유 공간과 가정집의 주소·전화는 관리자와 운송 중인 담당 기사만 봅니다. 공개 이름에 상세 주소를 쓰지 마세요.',
              )}
            </p>
            <Field label={tr('기본 마감시간 *')}>
              <input
                required
                type="time"
                value={form.cutoff}
                onChange={(e) => setForm({ ...form, cutoff: e.target.value })}
              />
            </Field>
            <Field label={tr('시간대')}>
              <Choice
                value={form.timezone}
                onChange={(timezone) => setForm({ ...form, timezone })}
                label={tr('시간대')}
                items={[
                  { value: 'Asia/Seoul', label: tr('한국 · UTC+9') },
                  { value: 'Asia/Shanghai', label: tr('중국 · UTC+8') },
                ]}
              />
            </Field>
          </div>
          <Field label={tr('대략 위치')}>
            <PlaceField value={spot} onChange={setSpot} />
          </Field>
          <label className="check-label">
            <Switch
              checked={form.active}
              onCheckedChange={(active) => setForm({ ...form, active })}
            />
            {tr('입고지 운영 중')}
          </label>
          <button className="btn primary w-full" disabled={busy}>
            {busy ? tr('저장 중…') : tr('입고지 저장')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
