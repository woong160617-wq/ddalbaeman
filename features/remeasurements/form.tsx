'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback } from '@/components/shared/controls';
import { Checkbox } from '@/components/ui/checkbox';
import {
  MeasurementsForm,
  measurementValues,
  type MeasurementDraft,
} from '@/features/weights/measurements-form';
import { api, post, message } from '@/lib/api';
import { needsMeasurements } from '@/domain/weights/types';
import { formatMoney } from '@/domain/money';
import type {
  MeasurementDetail,
  MeasuredPrice,
} from '@/domain/remeasurements/types';
import { PriceComparison } from './summary';
import { ScaleCapture } from '@/features/hardware/scale';
interface Preview {
  before: MeasuredPrice;
  after: MeasuredPrice;
  delta: number;
  baseId: string;
  orderRevision: string;
}
export function MeasurementForm({
  data,
  onSaved,
  onClose,
}: {
  data: MeasurementDetail;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [weight, setWeight] = useState(String(data.current.weight)),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [rows, setRows] = useState<MeasurementDraft[]>(() =>
    data.current.measurements.map((r) => ({
      key: crypto.randomUUID(),
      count: String(r.count),
      weightKg: String(r.weightKg),
      lengthCm: String(r.lengthCm),
      widthCm: String(r.widthCm),
      heightCm: String(r.heightCm),
    })),
  );
  const [evidence, setEvidence] = useState(data.evidence),
    [selected, setSelected] = useState<string[]>([]),
    [preview, setPreview] = useState<Preview | null>(null),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const url = `/api/orders/${data.order.id}/remeasurements`;
  function changed() {
    setPreview(null);
    setRequestId(crypto.randomUUID());
  }
  function payload() {
    return {
      weight: Number(weight),
      measurements: measurementValues(rows),
      reason,
    };
  }
  return (
    <form
      className="measurement-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          setPreview(
            await post<Preview>(url, { ...payload(), action: 'preview' }),
          );
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{tr('창고 실측 등록')}</h3>
      <p>
        {tr('박스 수')}
        {data.order.boxes}
        {tr(
          '개를 유지하여 실중량·외측 치수를 입력하세요. 접수 당시 요율로 화주 운임을 다시 산출하며 기사 지급액은 유지됩니다.',
        )}
      </p>
      <fieldset disabled={busy}>
        <Field label={tr('실측 총 실중량(kg)')}>
          <input
            type="number"
            min="0.01"
            max="30000"
            step="0.001"
            inputMode="decimal"
            required
            value={weight}
            onChange={(e) => {
              setWeight(e.target.value);
              changed();
            }}
          />
        </Field>
        <ScaleCapture
          orderId={data.order.id}
          onUse={(kg) => {
            setWeight(String(kg));
            changed();
          }}
        />
        <MeasurementsForm
          rows={rows}
          onChange={(r) => {
            setRows(r);
            changed();
          }}
          required={
            !!data.current.charge.weight &&
            needsMeasurements(data.current.charge.weight.policy)
          }
          onUseTotals={(boxes, w) => {
            if (boxes !== data.order.boxes) {
              setError(`박스 합계를 ${data.order.boxes}개에 맞추세요.`);
              return;
            }
            setWeight(String(w));
            changed();
          }}
        />
        <Field label={tr('실측 정정 사유')}>
          <textarea
            value={reason}
            required
            maxLength={1000}
            onChange={(e) => {
              setReason(e.target.value);
              changed();
            }}
            placeholder={tr('예: 포장 완료 후 계근 중량 차이')}
          />
        </Field>
        <h4>{tr('증빙 선택 · 1~5개')}</h4>
        <p className="help-text">
          {tr('계근표 또는 저울·치수 사진. PDF·PNG·JPG, 파일당 5MB.')}
        </p>
        {evidence.map((f) => (
          <label className="measurement-evidence" key={f.id}>
            <Checkbox
              checked={selected.includes(f.id)}
              disabled={!selected.includes(f.id) && selected.length >= 5}
              onCheckedChange={(v) => {
                setSelected(
                  v ? [...selected, f.id] : selected.filter((x) => x !== f.id),
                );
                setRequestId(crypto.randomUUID());
              }}
            />
            <span>{f.name}</span>
          </label>
        ))}
        <input
          aria-label={tr('실측 증빙 업로드')}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          onChange={async (e) => {
            const file = e.target.files?.[0],
              input = e.target;
            if (!file) return;
            if (file.size > 5 * 1024 * 1024) {
              setError('5MB 이하 증빙을 선택하세요.');
              return;
            }
            setBusy(true);
            setError('');
            try {
              const r = await api<{
                id: string;
              }>(`${url}/evidence?name=${encodeURIComponent(file.name)}`, {
                method: 'POST',
                body: file,
                headers: {
                  'Content-Type': file.type || 'application/octet-stream',
                },
              });
              setEvidence((v) => [
                ...v,
                {
                  id: r.id,
                  orderId: data.order.id,
                  name: file.name,
                  size: file.size,
                  contentType: file.type,
                  createdAt: new Date().toISOString(),
                },
              ]);
              setSelected((v) => (v.length < 5 ? [...v, r.id] : v));
              setRequestId(crypto.randomUUID());
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
              input.value = '';
            }
          }}
        />
        <div className="button-row">
          <button type="submit" className="btn secondary">
            {tr('차액 미리보기')}
          </button>
          <button type="button" className="btn secondary" onClick={onClose}>
            {tr('닫기')}
          </button>
        </div>
      </fieldset>
      <Feedback error={tr(error)} />
      {preview && (
        <>
          <PriceComparison
            before={preview.before}
            after={preview.after}
            currency={data.order.currency}
          />
          <p className="measurement-delta">
            {tr('차액')}
            {formatMoney(preview.delta, data.order.currency, locale)}{' '}
            {preview.delta < 0
              ? tr('감액')
              : preview.delta > 0
                ? tr('추가 청구')
                : tr('금액 변동 없음')}
          </p>
          <button
            type="button"
            className="btn"
            disabled={busy || !selected.length}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                await post(url, {
                  ...payload(),
                  requestId,
                  evidenceIds: selected,
                  baseId: preview.baseId,
                  orderRevision: preview.orderRevision,
                  expectedDelta: preview.delta,
                });
                onSaved();
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr('화주 확인 요청 저장')}
          </button>
        </>
      )}
    </form>
  );
}
