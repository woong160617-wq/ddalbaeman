'use client';
import { useState } from 'react';
import type { CustomsDraft, CustomsInput } from '@/domain/customs/types';
import { airIncoterms } from '@/domain/customs/types';
import type { PackingDocument } from '@/domain/packing/types';
import { issueCustoms } from '@/domain/customs/validation';
import { useAppLocale } from '@/features/i18n/provider';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { Switch } from '@/components/ui/switch';
import { currencyOptions, formatMoney, type Currency } from '@/domain/money';
import { api, post, message } from '@/lib/api';
import { PartyFields } from './party-fields';
import { CustomsItemFields } from './item-fields';
export function CustomsForm({
  orderId,
  packingId,
  packing,
  draft,
  defaults,
  canEdit,
  onEdited,
  onSaved,
}: {
  orderId: string;
  packingId: string;
  packing: PackingDocument;
  draft: CustomsDraft | null;
  defaults: CustomsInput;
  canEdit: boolean;
  onEdited: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t: tr, locale } = useAppLocale(),
    stale = !!draft && draft.packingId !== packingId,
    [input, setInput] = useState<CustomsInput>(() =>
      draft && !(stale && packing.trade)
        ? {
            ...draft.input,
            values: stale ? defaults.values : draft.input.values,
          }
        : defaults,
    ),
    [dirty, setDirty] = useState(!draft || stale),
    [requestId] = useState(() => crypto.randomUUID()),
    [issueId] = useState(() => crypto.randomUUID()),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [issued, setIssued] = useState('');
  function change<K extends keyof CustomsInput>(k: K, v: CustomsInput[K]) {
    setInput((x) => ({ ...x, [k]: v }));
    setDirty(true);
    onEdited();
  }
  let validation = '',
    total: number | null = null;
  try {
    total = issueCustoms(input, packing).total;
  } catch (e) {
    validation = message(e);
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await api('/api/orders/' + orderId + '/customs', {
            method: 'PUT',
            body: JSON.stringify({
              requestId,
              revision: draft?.revision || '',
              packingId,
              input,
            }),
          });
          await onSaved();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy || !canEdit}>
        {stale && (
          <p className="feedback error">
            {tr(
              packing.trade
                ? '패킹 변경 · 최신 단가와 코드를 다시 확인하세요.'
                : '패킹이 변경되어 품목 가액을 비웠습니다. 현재 품목을 확인하고 초안을 다시 저장하세요.',
            )}
          </p>
        )}
        <div className="form-grid">
          <Field label={tr('상업송장 번호')}>
            <input
              maxLength={100}
              value={input.invoiceNo}
              onChange={(e) => change('invoiceNo', e.target.value)}
            />
          </Field>
          <Field label={tr('송장 날짜')}>
            <input
              type="date"
              value={input.invoiceDate}
              onChange={(e) => change('invoiceDate', e.target.value)}
            />
          </Field>
          <Choice
            label={tr('서류 종류')}
            value={input.kind}
            onChange={(v) => change('kind', v as CustomsInput['kind'])}
            items={[
              { value: 'commercial', label: tr('상업송장') },
              { value: 'proforma', label: tr('견적송장') },
            ]}
          />
          <Choice
            label={tr('물품 가액 통화')}
            value={input.currency}
            onChange={(v) => change('currency', v as Currency)}
            items={currencyOptions}
          />
          <Field label={tr('수출 사유')}>
            <input
              maxLength={300}
              value={input.exportReason}
              onChange={(e) => change('exportReason', e.target.value)}
            />
          </Field>
          <Choice
            label={tr('항공·복합운송 거래조건')}
            value={input.incoterm}
            onChange={(v) => change('incoterm', v)}
            items={[
              { value: '', label: tr('선택하세요') },
              ...airIncoterms.map((v) => ({ value: v, label: v })),
            ]}
          />
          <Field label={tr('거래조건 지정 장소')}>
            <input
              maxLength={200}
              value={input.incotermPlace}
              onChange={(e) => change('incotermPlace', e.target.value)}
            />
          </Field>
          <Field label={tr('대금 지급 조건')}>
            <input
              maxLength={300}
              value={input.paymentTerms}
              onChange={(e) => change('paymentTerms', e.target.value)}
            />
          </Field>
        </div>
        <PartyFields
          label="수출자·송하인"
          value={input.shipper}
          onChange={(v) => change('shipper', v)}
        />
        <PartyFields
          label="수하인"
          value={input.consignee}
          onChange={(v) => change('consignee', v)}
        />
        <label>
          <Switch
            checked={input.importerSame}
            onCheckedChange={(v) => change('importerSame', v)}
          />
          {tr('수입자는 수하인과 동일')}
        </label>
        {!input.importerSame && (
          <PartyFields
            label="별도 수입자"
            value={input.importer}
            onChange={(v) => change('importer', v)}
          />
        )}
        <CustomsItemFields
          packing={packing}
          values={input.values}
          currency={input.currency}
          onChange={(v) => change('values', v)}
        />
        <div className="form-grid">
          {(
            [
              ['freight', '신고 운임'],
              ['insurance', '보험료'],
              ['other', '기타 비용'],
            ] as const
          ).map(([k, label]) => (
            <Field key={k} label={tr(label) + ' · ' + input.currency}>
              <input
                type="number"
                min="0"
                step={['CNY', 'USD'].includes(input.currency) ? '0.01' : '1'}
                value={input[k]}
                onChange={(e) => change(k, Number(e.target.value))}
              />
            </Field>
          ))}
          <Field label={tr('작성 책임자')}>
            <input
              maxLength={180}
              value={input.declaredBy}
              onChange={(e) => change('declaredBy', e.target.value)}
            />
          </Field>
          <Field label={tr('추가 설명')}>
            <textarea
              maxLength={1000}
              value={input.note}
              onChange={(e) => change('note', e.target.value)}
            />
          </Field>
        </div>
        <p>
          {tr('가액 합계')} ·{' '}
          {total === null
            ? tr('필수 정보 확인 필요')
            : formatMoney(total, input.currency, locale)}
        </p>
        {validation && (
          <p>
            {tr('발행 전 확인')} · {tr(validation)}
          </p>
        )}
        <Feedback error={error} />
        <div className="button-row">
          <button className="btn" type="submit">
            {tr('송장 초안 저장')}
          </button>
          <button
            className="btn btn-primary"
            type="button"
            disabled={dirty || stale || !draft || !!validation}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const r = await post<{ id: string }>(
                  '/api/orders/' + orderId + '/customs',
                  { requestId: issueId, revision: draft!.revision },
                );
                setIssued(r.id);
                await onSaved();
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr('저장 내용으로 송장 발행')}
          </button>
        </div>
        {dirty && <p>{tr('발행하려면 변경 내용을 먼저 저장하세요.')}</p>}
      </fieldset>
      {issued && (
        <a
          className="btn"
          href={'/customs/' + issued + '/print'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr('발행 송장 보기')}
        </a>
      )}
    </form>
  );
}
