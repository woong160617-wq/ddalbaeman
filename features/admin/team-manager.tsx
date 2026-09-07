'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Plus, Truck, Factory, Pencil, UserPlus, Copy } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Empty, Feedback } from '@/components/shared/controls';
import { PartnerForm } from './partner-form';
import { post, message } from '@/lib/api';
import type { Partner, Workspace } from '@/domain/types';
export function TeamManager({
  data,
  onUpdated,
}: {
  data: Workspace;
  onUpdated: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale();
  const [kind, setKind] = useState<'merchant' | 'driver'>('driver'),
    [editing, setEditing] = useState<Partner | null | undefined>(undefined),
    [error, setError] = useState(''),
    [invite, setInvite] = useState<{
      token: string;
      expiresAt: string;
    } | null>(null),
    [copied, setCopied] = useState(false),
    [busy, setBusy] = useState(false);
  async function makeInvite(partnerId: string) {
    setBusy(true);
    setError('');
    try {
      setInvite(await post('/api/invites', { partnerId }));
      setCopied(false);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('업체 · 기사 관리')}</p>
          <h1>{tr('업체 · 기사 관리')}</h1>
          <p>
            {tr(
              '입고지를 지정하고, 초대 코드로 각자의 업무 공간을 연결하세요.',
            )}
          </p>
        </div>
        <button className="btn primary" onClick={() => setEditing(null)}>
          <Plus size={17} />
          {kind === 'driver' ? tr('기사') : tr('업체')}
          {tr('등록')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      <Tabs
        value={kind}
        onValueChange={(v) => setKind(v as 'merchant' | 'driver')}
      >
        <TabsList className="mb-5">
          <TabsTrigger value="driver">
            <Truck size={16} />
            {tr('기사')}
          </TabsTrigger>
          <TabsTrigger value="merchant">
            <Factory size={16} />
            {tr('출고 업체')}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="directory-cards">
        {data.partners
          .filter((p) => p.kind === kind)
          .map((p) => (
            <article className="panel partner-card" key={p.id}>
              <div className="flex justify-between">
                <div className="directory-icon">
                  {kind === 'driver' ? (
                    <Truck size={23} />
                  ) : (
                    <Factory size={23} />
                  )}
                </div>
                <span
                  className={`badge ${!p.active ? 'gray' : p.available ? 'green' : 'orange'}`}
                >
                  {!p.active
                    ? tr('사용 중지')
                    : kind === 'merchant'
                      ? tr('사용 중')
                      : p.available
                        ? tr('운행 중')
                        : tr('오프라인')}
                </span>
              </div>
              <h2>{p.name}</h2>
              <p>{p.vehicle || p.address}</p>
              <a href={`tel:${p.phone}`} className="muted text-sm">
                {p.phone}
              </a>
              <div className="partner-destination">
                <small>
                  {kind === 'driver' ? tr('지정 입고지') : tr('기본 입고지')}
                </small>
                <strong>
                  {data.hubs.find((h) => h.id === p.hubId)?.name ||
                    tr('미지정')}
                </strong>
                {kind === 'driver' && (
                  <span>
                    {tr('적재 가능')}
                    {p.capacity}
                    {tr('박스 · 진행 중')}{' '}
                    {data.orders
                      .filter(
                        (o) =>
                          o.driverId === p.id &&
                          [
                            'assigned',
                            'picked_up',
                            'arrived',
                            'issue',
                          ].includes(o.status),
                      )
                      .reduce((n, o) => n + o.boxes, 0)}
                    {tr('박스')}
                  </span>
                )}
              </div>
              <div className="button-row">
                <button
                  className="btn small grow"
                  onClick={() => setEditing(p)}
                >
                  <Pencil size={14} />
                  {tr('수정')}
                </button>
                <button
                  className="btn small grow"
                  disabled={busy || !p.active}
                  onClick={() => makeInvite(p.id)}
                >
                  <UserPlus size={14} />
                  {tr('계정 초대')}
                </button>
              </div>
            </article>
          ))}
      </div>
      {!data.partners.some((p) => p.kind === kind) && (
        <section className="panel">
          <Empty
            title={
              kind === 'driver'
                ? tr('등록된 기사가 없습니다')
                : tr('등록된 업체가 없습니다')
            }
            description={tr(
              '입고지를 먼저 등록한 뒤 업체와 기사를 추가하세요.',
            )}
          />
        </section>
      )}
      <section className="panel member-panel">
        <div className="panel-heading">
          <h2>{tr('참여 계정')}</h2>
          <span className="muted text-sm">
            {data.members.length}
            {tr('명')}
          </span>
        </div>
        {data.members.map((m) => (
          <div className="member-row" key={m.id}>
            <div className="avatar">{m.name.slice(0, 1)}</div>
            <div>
              <strong>{m.name}</strong>
              <small>
                {m.email} ·{' '}
                {m.role === 'admin'
                  ? tr('관리자')
                  : data.partners.find((p) => p.id === m.partnerId)?.name}
              </small>
            </div>
            <label className="ml-auto check-label">
              <span>{m.active ? tr('사용 중') : tr('사용 중지')}</span>
              <Switch
                checked={m.active === 1}
                disabled={busy || m.role === 'admin'}
                onCheckedChange={async (active) => {
                  setBusy(true);
                  try {
                    await post('/api/directory/members', { id: m.id, active });
                    await onUpdated();
                  } catch (e) {
                    setError(message(e));
                  } finally {
                    setBusy(false);
                  }
                }}
                aria-label={tr('{0} 계정 사용', { '0': m.name })}
              />
            </label>
          </div>
        ))}
      </section>
      {editing !== undefined && (
        <PartnerForm
          key={editing?.id || kind}
          partner={editing}
          kind={kind}
          hubs={data.hubs}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined);
            await onUpdated();
          }}
        />
      )}
      {invite && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) setInvite(null);
          }}
        >
          <DialogContent style={{ maxWidth: 530 }}>
            <DialogTitle>{tr('업무 공간 초대 코드')}</DialogTitle>
            <DialogDescription>
              {tr(
                '사이트 접근이 허용된 계정이 로그인한 후 입력하면 연결됩니다. 코드는 24시간 동안 1회만 사용할 수 있습니다.',
              )}
            </DialogDescription>
            <textarea
              readOnly
              rows={3}
              aria-label={tr('초대 코드')}
              value={invite.token}
            />
            <p className="help-text">
              {tr(
                '상대방에게 이 사이트 주소와 초대 코드를 전달하세요. 사이트가 비공개이면 먼저 접근 권한을 허용해야 합니다.',
              )}
            </p>
            <button
              className="btn primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invite.token);
                  setCopied(true);
                } catch {
                  setError('코드를 선택해 직접 복사하세요.');
                }
              }}
            >
              <Copy size={16} />
              {copied ? tr('복사했습니다') : tr('초대 코드 복사')}
            </button>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
