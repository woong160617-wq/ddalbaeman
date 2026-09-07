'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback, Confirm, Choice } from '@/components/shared/controls';
import { Checkbox } from '@/components/ui/checkbox';
import { patch, message } from '@/lib/api';
import type { Consol, ConsolItem } from '@/domain/consols/types';
import { OrderPicker } from './order-picker';
export function MemberEditor({
  consol,
  items,
  onDone,
}: {
  consol: Consol;
  items: ConsolItem[];
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [mode, setMode] = useState('add'),
    [selected, setSelected] = useState<string[]>([]),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  async function save() {
    setBusy(true);
    setError('');
    try {
      await patch('/api/consols/' + consol.id, {
        requestId,
        revision: consol.revision,
        action: mode,
        orderIds: selected,
        reason,
      });
      onDone();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="cost-section"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy} className="cost-form">
        <h3>{tr('하우스 편성 변경')}</h3>
        <Choice
          label={tr('편성 변경 방식')}
          value={mode}
          items={[
            { value: 'add', label: tr('하우스 추가') },
            { value: 'remove', label: tr('하우스 제외') },
          ]}
          onChange={(v) => {
            setMode(v);
            setSelected([]);
          }}
        />
        {mode === 'add' ? (
          <OrderPicker
            flightId={consol.flightId}
            selected={selected}
            onChange={setSelected}
            available
          />
        ) : (
          <div className="cost-candidates">
            {items
              .filter((i) => i.activeKey)
              .map((i) => (
                <label key={i.id}>
                  <Checkbox
                    checked={selected.includes(i.orderId)}
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked
                          ? [...selected, i.orderId]
                          : selected.filter((id) => id !== i.orderId),
                      )
                    }
                  />
                  <span>
                    {i.reference} · {i.merchantName}
                  </span>
                </label>
              ))}
          </div>
        )}
        <Field label={tr('편성 변경 사유')}>
          <input
            required
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <Feedback error={tr(error)} />
        <button
          type="submit"
          disabled={!selected.length}
          className="btn primary"
        >
          {busy
            ? tr('처리 중…')
            : mode === 'add'
              ? tr('선택 하우스 추가')
              : tr('선택 하우스 제외')}
        </button>
      </fieldset>
    </form>
  );
}
const states = {
  seal: '편성 확정',
  reopen: '편성 재개',
  load: '탑재 확인',
  offload: '미탑재·하기 확인',
  void: '콘솔 취소',
};
export function StatusActions({
  consol,
  onDone,
}: {
  consol: Consol;
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale();
  const allowed =
    consol.status === 'draft'
      ? ['seal', 'void']
      : consol.status === 'sealed'
        ? ['load', 'reopen']
        : consol.status === 'loaded'
          ? ['offload']
          : [];
  const [action, setAction] = useState(''),
    [reason, setReason] = useState(''),
    [offload, setOffload] = useState(false),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  async function save() {
    setBusy(true);
    setError('');
    try {
      await patch('/api/consols/' + consol.id, {
        requestId,
        revision: consol.revision,
        action,
        reason,
        offloadConfirmed: offload,
      });
      onDone();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <section className="cost-section">
      <h3>{tr('편성 상태 처리')}</h3>
      <p className="billing-hint">
        {tr(
          '편성 확정·탑재 확인은 전체 입고, 패킹 등록, 실측 승인 후 가능합니다. 확정 후 패킹·실측을 수정하려면 편성을 재개하세요.',
        )}
      </p>
      <div className="billing-toolbar">
        {allowed.map((v) => (
          <button
            type="button"
            key={v}
            disabled={busy}
            className="btn secondary"
            onClick={() => {
              setAction(v);
              setReason('');
              setOffload(false);
              setRequestId(crypto.randomUUID());
            }}
          >
            {states[v as keyof typeof states]}
          </button>
        ))}
      </div>
      {action && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirm(true);
          }}
        >
          <Field label={states[action as keyof typeof states] + tr(' 사유')}>
            <input
              required
              disabled={busy}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          {action === 'offload' && (
            <label className="consol-check">
              <Checkbox
                checked={offload}
                disabled={busy}
                onCheckedChange={setOffload}
              />{' '}
              {tr('화물이 미탑재 또는 하기되어 출발지에 있음을 확인했습니다.')}
            </label>
          )}
          <Feedback error={tr(error)} />
          <button
            className="btn primary"
            disabled={busy || (action === 'offload' && !offload)}
            type="submit"
          >
            {tr('처리 내용 확인')}
          </button>
        </form>
      )}
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        busy={busy}
        title={states[action as keyof typeof states] || tr('상태 변경')}
        description={
          action === 'void'
            ? tr(
                '현재 하우스를 편성에서 제외하고 콘솔을 취소합니다. 오더는 취소되지 않습니다.',
              )
            : action === 'offload'
              ? tr(
                  '탑재 표시를 해제하고 편성을 재개합니다. 항편 마스터의 출발 이력은 유지됩니다.',
                )
              : reason
        }
        onConfirm={() => void save()}
      />
    </section>
  );
}
