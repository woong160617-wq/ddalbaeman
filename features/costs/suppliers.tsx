'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { post, patch, message } from '@/lib/api';
import { costCategories, type Supplier } from '@/domain/costs/types';
import { Pages, categoryLabel } from './shared';
function SupplierForm({
  supplier,
  onDone,
}: {
  supplier: Supplier | null;
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [form, setForm] = useState({
    name: supplier?.name || '',
    kind: supplier?.kind || 'consol',
    contact: supplier?.contact || '',
    note: supplier?.note || '',
    active: supplier ? !!supplier.active : true,
  });
  const [requestId] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function save() {
    setBusy(true);
    setError('');
    try {
      const data = { ...form, requestId, revision: supplier?.revision };
      if (supplier) await patch('/api/costs/suppliers/' + supplier.id, data);
      else await post('/api/costs/suppliers', data);
      onDone();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy} className="cost-form">
        <Field label={tr('공급처명')}>
          <input
            required
            maxLength={120}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Choice
          label={tr('공급처 구분')}
          value={form.kind}
          items={costCategories}
          onChange={(kind) => setForm({ ...form, kind })}
        />
        <Field label={tr('담당자 · 연락처')}>
          <input
            maxLength={200}
            value={form.contact}
            onChange={(e) => setForm({ ...form, contact: e.target.value })}
          />
        </Field>
        <Field label={tr('메모')}>
          <textarea
            maxLength={1000}
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
          />
        </Field>
        <label className="cost-switch">
          <Switch
            checked={form.active}
            onCheckedChange={(active) => setForm({ ...form, active })}
          />{' '}
          {tr('신규 원가 등록에 사용')}
        </label>
        <Feedback error={tr(error)} />
        <button className="btn primary" type="submit">
          {busy ? tr('저장 중…') : tr('공급처 저장')}
        </button>
      </fieldset>
    </form>
  );
}
export function SupplierManager() {
  const { t: tr } = useAppLocale();
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<Supplier | null | undefined>();
  const { data, error, refresh } = useBillingResource<{
    rows: Supplier[];
    total: number;
  }>('/api/costs/suppliers?' + new URLSearchParams({ q, page: String(page) }));
  return (
    <section>
      <div className="billing-toolbar">
        <input
          aria-label={tr('공급처 관리 검색')}
          placeholder={tr('공급처명 · 담당자 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <button className="btn primary" onClick={() => setSelected(null)}>
          {tr('공급처 추가')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      {!data && !error && <p>{tr('공급처를 불러오는 중…')}</p>}
      <div className="billing-table-wrap">
        <table className="billing-table">
          <thead>
            <tr>
              <th>{tr('공급처')}</th>
              <th>{tr('구분')}</th>
              <th>{tr('연락처')}</th>
              <th>{tr('사용 상태')}</th>
              <th>{tr('관리')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{tr(categoryLabel(s.kind))}</td>
                <td>{s.contact || '—'}</td>
                <td>{s.active ? tr('사용 중') : tr('중지')}</td>
                <td>
                  <button
                    className="btn secondary"
                    onClick={() => setSelected(s)}
                  >
                    {tr('수정')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && !data.rows.length && (
        <p className="empty-small">
          {tr('항공사·콘솔사·통관사 등 비용을 지급할 공급처를 추가하세요.')}
        </p>
      )}
      <Pages page={page} total={data?.total || 0} onChange={setPage} />
      <Dialog
        open={selected !== undefined}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined);
        }}
      >
        <DialogContent className="cost-dialog">
          <DialogTitle>
            {selected ? tr('공급처 수정') : tr('공급처 추가')}
          </DialogTitle>
          <DialogDescription>
            {tr('사용을 중지해도 기존 원가와 지급 기록은 보관됩니다.')}
          </DialogDescription>
          {selected !== undefined && (
            <SupplierForm
              supplier={selected}
              onDone={() => {
                setSelected(undefined);
                void refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
