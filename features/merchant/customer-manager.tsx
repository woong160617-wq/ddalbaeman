'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Pages } from '@/features/costs/shared';
import { Plus, Search, UserRound, Pencil, PackagePlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Empty, Field, Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import type { Customer, Workspace } from '@/domain/types';
export function CustomerManager({
  data,
  merchantId,
  onUpdated,
  onCreate,
}: {
  data: Workspace;
  merchantId?: string;
  onUpdated: () => Promise<void>;
  onCreate: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [search, setSearch] = useState(''),
    [editing, setEditing] = useState<Customer | null | undefined>(undefined),
    [page, setPage] = useState(0);
  const {
    data: loaded,
    error,
    refresh,
  } = useLiveResource<{ rows: Customer[]; total: number }>(
    `/api/customers?${new URLSearchParams({ merchantId: merchantId || '', q: search, page: String(page) })}`,
  );
  const list = loaded?.rows || [];
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('저장된 고객')}</p>
          <h1>{tr('고객 관리')}</h1>
          <p>
            {tr(
              '접수할 때 저장한 고객을 다시 불러오세요. 같은 고객의 주소는 최신 정보로 갱신됩니다.',
            )}
          </p>
        </div>
        <button className="btn primary" onClick={() => setEditing(null)}>
          <Plus size={17} />
          {tr('고객 등록')}
        </button>
      </div>
      <section className="panel">
        <Feedback error={error} />
        <div className="list-toolbar">
          <div className="searchbox">
            <Search size={17} />
            <input
              aria-label={tr('고객 검색')}
              placeholder={tr('고객명, 연락처, 주소 검색')}
              value={search}
              onChange={(e) => {
                setPage(0);
                setSearch(e.target.value);
              }}
            />
          </div>
          <span className="muted text-sm">
            {loaded?.total || 0}
            {tr('명')}
          </span>
        </div>
        {list.map((c) => (
          <article className="customer-row" key={c.id}>
            <div className="cargo-icon">
              <UserRound size={22} />
            </div>
            <div className="grow">
              <strong>{c.name}</strong>
              <p>
                {c.phone} · {c.address}
              </p>
              <small>
                {data.partners.find((p) => p.id === c.merchantId)?.name}
              </small>
            </div>
            <button className="btn small" onClick={() => setEditing(c)}>
              <Pencil size={14} />
              {tr('수정')}
            </button>
          </article>
        ))}
        {!list.length && (
          <Empty
            title={tr('저장된 고객이 없습니다')}
            description={tr(
              '오더 접수 시 ‘고객 정보 자동저장’을 켜면 고객 목록에 자동으로 추가됩니다.',
            )}
          >
            <button className="btn" onClick={onCreate}>
              <PackagePlus size={17} />
              {tr('오더 접수')}
            </button>
          </Empty>
        )}
        <Pages page={page} total={loaded?.total || 0} onChange={setPage} />
      </section>
      {editing !== undefined && (
        <CustomerForm
          customer={editing}
          data={data}
          merchantId={merchantId}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined);
            await onUpdated();
            await refresh();
          }}
        />
      )}
    </>
  );
}
function CustomerForm({
  customer,
  data,
  merchantId,
  onClose,
  onSaved,
}: {
  customer: Customer | null;
  data: Workspace;
  merchantId?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale();
  const merchants = data.partners.filter(
    (p) => p.kind === 'merchant' && p.active,
  );
  const [form, setForm] = useState({
      merchantId:
        customer?.merchantId ||
        merchantId ||
        data.member.partnerId ||
        merchants[0]?.id ||
        '',
      name: customer?.name || '',
      phone: customer?.phone || '',
      address: customer?.address || '',
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent style={{ maxWidth: 520 }}>
        <DialogTitle>
          {tr('고객')}
          {customer ? tr('수정') : tr('등록')}
        </DialogTitle>
        <DialogDescription>
          {tr(
            '수정한 정보는 다음 접수부터 적용됩니다. 기존 오더 정보는 유지됩니다.',
          )}
        </DialogDescription>
        <Feedback error={tr(error)} />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await post('/api/directory/customers', {
                ...form,
                ...(customer ? { id: customer.id } : {}),
              });
              await onSaved();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label={tr('소속 출고 업체')}>
            <Choice
              disabled={!!customer || data.member.role === 'merchant'}
              label={tr('출고 업체')}
              value={form.merchantId}
              onChange={(merchantId) => setForm({ ...form, merchantId })}
              items={merchants.map((p) => ({ value: p.id, label: p.name }))}
            />
          </Field>
          {[
            ['name', tr('고객명')],
            ['phone', tr('연락처')],
            ['address', tr('고객 주소')],
          ].map(([key, label]) => (
            <Field key={key} label={label + ' *'}>
              <input
                required
                maxLength={key === 'address' ? 400 : 100}
                value={form[key as keyof typeof form]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </Field>
          ))}
          <button
            className="btn primary w-full"
            disabled={busy || !form.merchantId}
          >
            {busy ? tr('저장 중…') : tr('고객 저장')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
