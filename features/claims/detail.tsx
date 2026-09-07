'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { ClaimDetail } from '@/domain/claims';
import { claimKinds, claimStatuses, claimResolutions } from '@/domain/claims';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { api, post, message } from '@/lib/api';
import { formatTime } from '@/domain/orders';
import { formatMoney, majorAmount } from '@/domain/money';
import { ClaimOrderPicker, type ClaimOrderChoice } from './order-picker';
import { downloadCsv } from '@/features/settlement/export';
export function ClaimPanel({
  id,
  admin,
  admins,
  onUpdated,
}: {
  id: string;
  admin: boolean;
  admins: {
    id: string;
    name: string;
  }[];
  onUpdated: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const {
      data,
      error: loadError,
      refresh,
    } = useBillingResource<ClaimDetail>('/api/claims/' + id),
    [note, setNote] = useState(''),
    [assigned, setAssigned] = useState(''),
    [due, setDue] = useState(''),
    [resolution, setResolution] = useState('none'),
    [amount, setAmount] = useState(''),
    [transaction, setTransaction] = useState(''),
    [replacement, setReplacement] = useState<ClaimOrderChoice | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function runAction(operation: string) {
    if (!data) return;
    setBusy(true);
    setError('');
    try {
      await post('/api/claims/' + id, {
        action: operation,
        requestId: crypto.randomUUID(),
        revision: data.claim.revision,
        note,
        assignedTo: assigned || data.claim.assignedTo,
        dueAt: due ? new Date(due).toISOString() : data.claim.dueAt,
        resolution,
        amount: Number(amount),
        transactionRef: transaction,
        replacementOrderId: replacement?.id,
      });
      setNote('');
      void refresh();
      onUpdated();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <Feedback error={loadError} />;
  const c = data.claim,
    active = ['open', 'investigating'].includes(c.status);
  return (
    <section>
      <h2>
        {c.reference} · {tr(claimKinds.find((k) => k.value === c.kind)?.label)}
      </h2>
      <p>
        {tr(claimStatuses.find((s) => s.value === c.status)?.label)}
        {tr('· 대상')}
        {JSON.parse(c.parcels).join(', ')}
        {tr('번 박스')}
      </p>
      <p>{c.description}</p>
      <p>
        {tr('처리 기한')}
        {formatTime(c.dueAt, undefined, locale)}
        {active && c.dueAt < new Date().toISOString() ? tr(' · 기한 경과') : ''}
      </p>
      <p>
        {tr('담당')}
        {admins.find((a) => a.id === c.assignedTo)?.name ||
          (!c.assignedTo ? tr('미지정') : tr('관리 담당자'))}
      </p>
      <Feedback error={error || loadError} />
      <h3>{tr('증빙')}</h3>
      {data.files.map((f) => (
        <p key={f.id}>
          <a href={`/api/claims/${id}/files/${f.id}`}>{f.filename}</a> ·{' '}
          {Math.ceil(f.size / 1024)}KB
        </p>
      ))}
      {active && (
        <Field label={tr('사진·PDF 증빙 (최대 20개, 각 5MB)')}>
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.pdf"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              setError('');
              try {
                const form = new FormData();
                form.append('file', f);
                await api('/api/claims/' + id + '/files', {
                  method: 'POST',
                  body: form,
                });
                void refresh();
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          />
        </Field>
      )}
      <Field label={tr('처리 메모')}>
        <textarea
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <button
        className="btn secondary"
        disabled={busy || !note.trim()}
        onClick={() => void runAction('note')}
      >
        {tr('메모 추가')}
      </button>
      {admin && active && (
        <>
          <h3>{tr('담당·기한')}</h3>
          <Choice
            label={tr('관리 담당자')}
            value={assigned || c.assignedTo || ''}
            onChange={setAssigned}
            items={admins.map((a) => ({ value: a.id, label: a.name }))}
          />
          <Field label={tr('새 처리 기한 (이 기기 현지시간)')}>
            <input
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </Field>
          <button
            className="btn secondary"
            disabled={busy || !note.trim()}
            onClick={() => void runAction('assign')}
          >
            {tr('담당·기한 저장')}
          </button>
          <h3>{tr('처리 결과')}</h3>
          <Choice
            label={tr('완료 유형')}
            value={resolution}
            onChange={setResolution}
            items={claimResolutions}
          />
          {resolution === 'compensation' && (
            <Field label={tr('실제 보상 지급액 · ') + c.currency}>
              <input
                type="number"
                min={0}
                step={
                  c.currency === 'USD' || c.currency === 'CNY' ? '0.01' : '1'
                }
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
          )}
          {['compensation', 'returned'].includes(resolution) && (
            <Field label={tr('실제 지급·반송 확인번호')}>
              <input
                value={transaction}
                onChange={(e) => setTransaction(e.target.value)}
                maxLength={200}
              />
            </Field>
          )}
          {resolution === 'replacement' && (
            <ClaimOrderPicker
              value={replacement}
              onChange={setReplacement}
              merchantId={c.merchantId}
            />
          )}
          <p>
            {tr(
              '보상은 실제 지급한 내역을 기록합니다. 이 화면에서 송금하거나 기존 정산서 금액을 변경하지 않습니다.',
            )}
          </p>
          <div className="button-row">
            <button
              className="btn primary"
              disabled={busy || !note.trim()}
              onClick={() => void runAction('resolve')}
            >
              {tr('처리 완료')}
            </button>
            <button
              className="btn secondary"
              disabled={busy || !note.trim()}
              onClick={() => void runAction('reject')}
            >
              {tr('사유와 함께 반려')}
            </button>
          </div>
        </>
      )}
      {admin && !active && (
        <button
          className="btn secondary"
          disabled={busy || !note.trim()}
          onClick={() => void runAction('reopen')}
        >
          {tr('사유와 함께 재개')}
        </button>
      )}
      {c.resolution && (
        <p>
          {tr('결과')}{' '}
          {tr(claimResolutions.find((r) => r.value === c.resolution)?.label)} ·{' '}
          {formatMoney(c.amount, c.currency, locale)} · {c.transactionRef}
          {c.replacementOrderId && tr(' · 재배송 오더 연결됨')}
        </p>
      )}
      <h3>{tr('처리 이력')}</h3>
      <button
        className="btn secondary"
        onClick={() =>
          downloadCsv(tr('클레임_') + c.reference + '.csv', [
            [
              tr('오더'),
              tr('유형'),
              tr('상태'),
              tr('통화'),
              tr('현재 보상액'),
              tr('확인번호'),
            ],
            [
              c.reference,
              c.kind,
              c.status,
              c.currency,
              majorAmount(c.amount, c.currency),
              c.transactionRef,
            ],
            [tr('일시'), tr('담당자'), tr('작업'), tr('메모'), tr('기록')],
            ...data.events.map((e) => [
              e.createdAt,
              e.actorName,
              e.action,
              e.note,
              e.payload,
            ]),
          ])
        }
      >
        {tr('클레임 이력 CSV')}
      </button>
      {data.events.map((e) => (
        <article className="tracking-summary" key={e.id}>
          <strong>
            {formatTime(e.createdAt, undefined, locale)} · {e.actorName} ·{' '}
            {(
              {
                note: tr('메모'),
                assign: tr('담당·기한 변경'),
                resolve: tr('처리 완료'),
                reject: tr('반려'),
                reopen: tr('재개'),
              } as Record<string, string>
            )[e.action] || tr(e.action)}
          </strong>
          <p>{e.note}</p>
        </article>
      ))}
    </section>
  );
}
