'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState, useRef } from 'react';
import { useLiveResource } from '@/hooks/use-live-resource';
import {
  FileUp,
  QrCode,
  UserRound,
  Package,
  MapPin,
  Check,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from '@/components/ui/combobox';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import type { Workspace, Customer } from '@/domain/types';
import { phone as validatePhone, text, ensure } from '@/domain/validation';
import { spaceIssue } from '@/domain/sharing';
import { localInput, toUtc } from '@/domain/orders';
import { api, post, message } from '@/lib/api';
import {
  currencies,
  currencyOptions,
  formatMoney,
  type Currency,
} from '@/domain/money';
import { type FlightRow } from '@/domain/flights';
import { OrderFlightPicker } from '@/features/flights/order-flight-picker';
import {
  MeasurementsForm,
  measurementValues,
  type MeasurementDraft,
} from '@/features/weights/measurements-form';
import { quoteOrder } from '@/features/weights/order-quote';
import { WeightSummary } from '@/features/weights/weight-summary';
import { TariffSummary } from '@/features/tariffs/summary';
import { ContractSummary } from '@/features/contracts/summary';
import { ScaleCapture } from '@/features/hardware/scale';
function pickupTime(guided: boolean, zone: string) {
  return localInput(
    new Date(Date.now() + (guided ? 0 : 1800000)).toISOString(),
    zone,
  );
}
function validateSchedule(deadline: string, pickupAt: string, zone: string) {
  const end = toUtc(deadline, zone);
  ensure(Date.parse(end) > Date.now(), '입고 마감시간은 현재 이후여야 합니다.');
  ensure(
    toUtc(pickupAt, zone) < end,
    '픽업 준비시간은 입고 마감시간보다 빨라야 합니다.',
  );
}
function defaultDeadline(cutoff: string, zone: string) {
  const next = new Date(Date.now() + 3600000);
  const day = localInput(next.toISOString(), zone).slice(0, 10);
  let raw = day + 'T' + cutoff;
  if (Date.parse(toUtc(raw, zone)) < next.getTime())
    raw =
      localInput(new Date(next.getTime() + 86400000).toISOString(), zone).slice(
        0,
        10,
      ) +
      'T' +
      cutoff;
  return raw;
}
export function OrderForm({
  data,
  simple = false,
  merchantId: initialMerchant,
  open,
  onClose,
  onCreated,
}: {
  data: Workspace;
  simple?: boolean;
  merchantId?: string;
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [guided, setGuided] = useState(simple);
  const [step, setStep] = useState(0);
  const dirty = useRef(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const merchants = data.partners.filter(
      (p) => p.kind === 'merchant' && p.active,
    ),
    initial =
      merchants.find(
        (p) => p.id === (initialMerchant || data.member.partnerId),
      ) || merchants[0],
    firstHub =
      data.hubs.find((h) => h.id === initial?.hubId && h.active) ||
      data.hubs.find((h) => h.active);
  const [merchantId, setMerchantId] = useState(initial?.id || ''),
    [flight, setFlight] = useState<FlightRow | null>(null),
    [hubId, setHubId] = useState(firstHub?.id || ''),
    [customer, setCustomer] = useState<Customer | null>(null),
    [name, setName] = useState(''),
    [phone, setPhone] = useState(''),
    [address, setAddress] = useState(''),
    [pickupAddress, setPickupAddress] = useState(initial?.address || ''),
    [pickupPhone, setPickupPhone] = useState(initial?.phone || ''),
    [boxes, setBoxes] = useState('1'),
    [weight, setWeight] = useState('1'),
    [items, setItems] = useState(''),
    [notes, setNotes] = useState(''),
    [fee, setFee] = useState('0'),
    [currency, setCurrency] = useState<Currency>(
      firstHub?.timezone === 'Asia/Shanghai' ? 'CNY' : 'KRW',
    ),
    [saveCustomer, setSaveCustomer] = useState(true),
    [files, setFiles] = useState<File[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [createdId, setCreatedId] = useState(''),
    [requestId] = useState(() => crypto.randomUUID());
  const zone = data.hubs.find((h) => h.id === hubId)?.timezone || 'Asia/Seoul';
  const space = data.hubs.find((h) => h.id === hubId)?.sharing;
  const selectedRate = flight?.rates.find((r) => r.currency === currency);
  const [measurements, setMeasurements] = useState<MeasurementDraft[]>([]);
  const quote = quoteOrder(selectedRate, weight, boxes, measurements);
  const quoted = quote.charge
    ? formatMoney(quote.charge.amount, currency, locale)
    : quote.error;
  const [deadline, setDeadline] = useState(() =>
      defaultDeadline(
        firstHub?.cutoff || '22:00',
        firstHub?.timezone || 'Asia/Seoul',
      ),
    ),
    [pickupAt, setPickupAt] = useState(() =>
      pickupTime(guided, firstHub?.timezone || 'Asia/Seoul'),
    );
  const [customerSearch, setCustomerSearch] = useState('');
  const { data: customerRows, error: customerError } = useLiveResource<{
    rows: Customer[];
    total: number;
  }>(
    merchantId
      ? `/api/customers?${new URLSearchParams({ merchantId, q: customerSearch.slice(0, 100) })}`
      : null,
    false,
  );
  const saved = customerRows?.rows || [];
  function selectCustomer(value: Customer | null) {
    dirty.current = true;
    setCustomer(value);
    if (value) {
      setName(value.name);
      setPhone(value.phone);
      setAddress(value.address);
    }
  }
  function changeMerchant(value: string) {
    setFlight(null);
    dirty.current = true;
    setMerchantId(value);
    setCustomer(null);
    setName('');
    setPhone('');
    setAddress('');
    const p = merchants.find((p) => p.id === value);
    setPickupAddress(p?.address || '');
    setPickupPhone(p?.phone || '');
    if (p?.hubId) changeHub(p.hubId);
  }
  function changeHub(value: string) {
    setFlight(null);
    dirty.current = true;
    setHubId(value);
    const h = data.hubs.find((h) => h.id === value);
    setDeadline(
      defaultDeadline(h?.cutoff || '22:00', h?.timezone || 'Asia/Seoul'),
    );
    setPickupAt(pickupTime(guided, h?.timezone || 'Asia/Seoul'));
  }
  function goTo(page: number) {
    setStep(page);
    setError('');
    stepHeading.current?.focus();
    stepHeading.current?.scrollIntoView?.({ block: 'nearest' });
  }
  function validateStep(page: number) {
    if (page === 0) {
      ensure(
        merchants.some((p) => p.id === merchantId),
        '사용 가능한 출고 업체를 선택하세요.',
      );
      text(name, '고객명', 100);
      validatePhone(phone);
      text(address, '고객 주소', 400);
    } else if (page === 1) {
      ensure(
        data.hubs.some((h) => h.active && h.id === hubId),
        '사용 가능한 입고지를 선택하세요.',
      );
      text(pickupAddress, '픽업 주소', 400);
      validatePhone(pickupPhone);
      validateSchedule(deadline, pickupAt, zone);
      const issue = spaceIssue(
        data.hubs.find((h) => h.id === hubId),
        deadline,
        0,
      );
      ensure(!issue, issue);
    } else {
      text(items, '품목', 200);
      const issue = spaceIssue(
        data.hubs.find((h) => h.id === hubId),
        deadline,
        Number(boxes),
      );
      ensure(!issue, issue);
    }
  }
  async function submit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (guided && !createdId) {
      for (let page = 0; page <= Math.min(step, 2); page++) {
        try {
          validateStep(page);
        } catch (e) {
          goTo(page);
          setError(message(e));
          return;
        }
      }
      if (step < 3) {
        goTo(step + 1);
        return;
      }
    }
    setBusy(true);
    setError('');
    let oid = createdId;
    try {
      if (!oid) {
        const result = await post<{
          id: string;
        }>('/api/orders', {
          requestId,
          flightId: flight?.id,
          flightRevision: flight?.revision,
          rateRevision: selectedRate?.revision,
          quotedAmount: flight ? quote.charge?.amount : undefined,
          contractId: selectedRate?.contract?.id,
          contractRevision: selectedRate?.contract?.revision,
          ...(flight ? { measurements: measurementValues(measurements) } : {}),
          merchantId,
          customerName: name,
          customerPhone: phone,
          customerAddress: address,
          pickupAddress,
          pickupPhone,
          hubId,
          boxes: Number(boxes),
          weight: Number(weight),
          items,
          notes,
          fee: Number(fee),
          currency,
          deadline: toUtc(deadline, zone),
          pickupAt: toUtc(pickupAt, zone),
          saveCustomer,
        });
        oid = result.id;
        setCreatedId(oid);
      }
      const remaining: File[] = [];
      for (const file of files) {
        try {
          const body = new FormData();
          body.append('file', file);
          await api(`/api/orders/${oid}/files`, { method: 'POST', body });
        } catch {
          remaining.push(file);
        }
      }
      setFiles(remaining);
      if (remaining.length) {
        setError(
          `오더는 접수되었습니다. ${remaining.length}개 파일 업로드가 실패했습니다. 다시 올리거나 상세 화면에서 추가하세요.`,
        );
        return;
      }
      onCreated(oid);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (
          !v &&
          !busy &&
          (!simple ||
            createdId ||
            !dirty.current ||
            window.confirm(tr('입력한 내용을 버리고 닫을까요?')))
        )
          onClose();
      }}
    >
      <DialogContent className="order-form-dialog" style={{ maxWidth: 800 }}>
        <DialogTitle>
          <span className="eyebrow block">
            {guided ? tr('실제 업무') : tr('신규 오더')}
          </span>
          {tr('새 오더 접수')}
        </DialogTitle>
        <DialogDescription>
          {tr('접수하면 박스마다 QR 라벨이 자동으로 만들어집니다.')}
        </DialogDescription>
        <form
          onSubmit={submit}
          onChange={() => {
            dirty.current = true;
          }}
        >
          {guided && (
            <div className="start-tools start-wizard">
              <h3 tabIndex={-1} ref={stepHeading} aria-live="polite">
                {step + 1} / 4 ·{' '}
                {
                  [
                    tr('출고 업체와 고객'),
                    tr('픽업과 입고'),
                    tr('물량과 패킹'),
                    tr('접수 전 확인'),
                  ][step]
                }
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setGuided(false);
                  setError('');
                }}
              >
                {tr('전체 양식 열기')}
              </button>
            </div>
          )}
          {guided && !merchants.length && (
            <Feedback error={tr('사용 가능한 출고 업체를 선택하세요.')} />
          )}
          {guided && !firstHub && (
            <Feedback error={tr('사용 가능한 입고지를 선택하세요.')} />
          )}
          <Feedback error={tr(error)} />
          {createdId && (
            <Feedback
              success={tr('오더 접수 완료 · 첨부 파일을 마무리하세요.')}
            />
          )}
          <fieldset disabled={busy || !!createdId}>
            {!guided && (
              <OrderFlightPicker
                key={merchantId}
                merchantId={merchantId}
                selected={flight}
                onSelect={(f) => {
                  setFlight(f);
                  if (f) {
                    const nextZone =
                      data.hubs.find((h) => h.id === f.hubId)?.timezone ||
                      'Asia/Seoul';
                    setHubId(f.hubId);
                    setDeadline(localInput(f.cutoffAt, nextZone));
                    setPickupAt(localInput(toUtc(pickupAt, zone), nextZone));
                    if (
                      !f.rates.some((r) => r.currency === currency) &&
                      f.rates[0]
                    )
                      setCurrency(f.rates[0].currency);
                  }
                }}
              />
            )}
            <fieldset
              className="form-section"
              disabled={guided && step !== 0}
              hidden={guided && step !== 0}
            >
              <h3>
                <UserRound size={18} />
                {tr('출고 업체와 고객')}
              </h3>
              <div className="form-grid">
                <Field label={tr('출고 업체 *')}>
                  <Choice
                    label={tr('출고 업체')}
                    value={merchantId}
                    onChange={changeMerchant}
                    items={merchants.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    disabled={data.member.role === 'merchant'}
                  />
                </Field>
                <Field label={tr('저장된 고객 불러오기')}>
                  <Combobox
                    onInputValueChange={setCustomerSearch}
                    items={saved}
                    itemToStringLabel={(c: Customer) =>
                      `${c.name} · ${c.phone}`
                    }
                    value={customer}
                    onValueChange={selectCustomer}
                  >
                    <ComboboxInput
                      placeholder={tr('고객명 또는 연락처 검색')}
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>
                        {tr('저장된 고객이 없습니다.')}
                      </ComboboxEmpty>
                      <ComboboxList>
                        {(c: Customer) => (
                          <ComboboxItem key={c.id} value={c}>
                            {c.name} · {c.phone}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  <Feedback error={customerError} />
                </Field>
                <Field label={tr('고객명 *')}>
                  <input
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={tr('고객 또는 수취 업체명')}
                  />
                </Field>
                <Field label={tr('고객 연락처 *')}>
                  <input
                    required
                    type="tel"
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="010-0000-0000 / +86…"
                  />
                </Field>
              </div>
              <Field label={tr('고객 주소 *')}>
                <input
                  required
                  maxLength={400}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={tr('받는 분의 주소를 입력하세요')}
                />
              </Field>
              <label className="check-label">
                <Checkbox
                  checked={saveCustomer}
                  onCheckedChange={(v) => setSaveCustomer(v === true)}
                />{' '}
                {tr('고객 정보 자동저장')}{' '}
                <span>{tr('다음 접수 때 바로 불러올 수 있어요.')}</span>
              </label>
            </fieldset>
            <fieldset
              className="form-section"
              disabled={guided && step !== 1}
              hidden={guided && step !== 1}
            >
              <h3>
                <MapPin size={18} />
                {tr('픽업과 입고')}
              </h3>
              {space && (
                <p className="space-hint">
                  {tr('집하지 운영 시간')} {space.opens}–{space.closes} ·{' '}
                  {space.accepting ? tr('남은 자리') : tr('예약 중지')}{' '}
                  {space.accepting ? space.capacity - space.reserved : 0}{' '}
                  {tr('박스')}
                </p>
              )}
              <div className="form-grid">
                <Field label={tr('픽업 주소 *')}>
                  <input
                    required
                    value={pickupAddress}
                    maxLength={400}
                    onChange={(e) => setPickupAddress(e.target.value)}
                  />
                </Field>
                <Field label={tr('픽업 담당자 연락처 *')}>
                  <input
                    required
                    type="tel"
                    value={pickupPhone}
                    maxLength={30}
                    onChange={(e) => setPickupPhone(e.target.value)}
                  />
                </Field>
                <Field label={tr('특송회사 · 입고지 *')}>
                  <Choice
                    label={tr('입고지')}
                    disabled={!!flight}
                    value={hubId}
                    onChange={changeHub}
                    items={data.hubs
                      .filter((h) => h.active)
                      .map((h) => ({
                        value: h.id,
                        label: `${h.company} · ${h.name}`,
                      }))}
                  />
                </Field>
                <Field
                  label={tr('업주 운송비 ({0})', {
                    '0': currencies[currency].name,
                  })}
                  hint={
                    flight
                      ? tr('항편 단가 × 물량으로 자동 산출됩니다.')
                      : tr('관리자가 정산·결제 메뉴에서 청구서를 발행합니다.')
                  }
                >
                  {flight ? (
                    <output className="quoted-price">
                      {quoted || tr('선택한 통화의 단가가 없습니다.')}
                    </output>
                  ) : (
                    <input
                      type="number"
                      required
                      min={0}
                      step={currencies[currency].digits === 2 ? '0.01' : '1'}
                      max={1e12 / 10 ** currencies[currency].digits}
                      value={fee}
                      onChange={(e) => setFee(e.target.value)}
                    />
                  )}
                </Field>
                <Field
                  label={tr('운송비 통화')}
                  hint={tr('환율을 적용한 자동 환산은 하지 않습니다.')}
                >
                  <Choice
                    label={tr('운송비 통화')}
                    value={currency}
                    onChange={(v) => setCurrency(v as Currency)}
                    items={
                      flight
                        ? currencyOptions.filter((c) =>
                            flight.rates.some((r) => r.currency === c.value),
                          )
                        : currencyOptions
                    }
                  />
                </Field>
                <Field
                  label={tr('픽업 준비시간 * ({0} 시간)', {
                    '0': zone === 'Asia/Shanghai' ? tr('중국') : tr('한국'),
                  })}
                >
                  <input
                    type="datetime-local"
                    required
                    value={pickupAt}
                    onChange={(e) => setPickupAt(e.target.value)}
                  />
                </Field>
                <Field
                  label={tr('입고 마감시간 * ({0} 시간)', {
                    '0': zone === 'Asia/Shanghai' ? tr('중국') : tr('한국'),
                  })}
                >
                  <input
                    type="datetime-local"
                    required
                    value={deadline}
                    readOnly={!!flight}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </Field>
              </div>
            </fieldset>
            <fieldset
              className="form-section"
              disabled={guided && step !== 2}
              hidden={guided && step !== 2}
            >
              <h3>
                <Package size={18} />
                {tr('물량과 패킹')}
              </h3>
              <div className="form-grid three">
                <Field label={tr('박스 수 *')}>
                  <input
                    type="number"
                    required
                    min={1}
                    max={300}
                    step={1}
                    value={boxes}
                    onChange={(e) => setBoxes(e.target.value)}
                  />
                </Field>
                <Field label={tr('총 실중량 (kg) *')}>
                  <input
                    type="number"
                    required
                    min={0.01}
                    max={30000}
                    step="0.001"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                  />
                </Field>
                <Field label={tr('품목 *')}>
                  <input
                    required
                    maxLength={200}
                    value={items}
                    onChange={(e) => setItems(e.target.value)}
                    placeholder={tr('의류, 잡화 등')}
                  />
                </Field>
              </div>
              {!guided && (
                <ScaleCapture onUse={(kg) => setWeight(String(kg))} />
              )}
              {flight && (
                <>
                  <MeasurementsForm
                    rows={measurements}
                    onChange={setMeasurements}
                    required={!!selectedRate?.requiresMeasurements}
                    onUseTotals={(b, w) => {
                      setBoxes(String(b));
                      setWeight(String(w));
                    }}
                  />
                  <WeightSummary weight={quote.charge?.weight} />
                  <TariffSummary
                    tariff={quote.charge?.tariff}
                    currency={currency}
                  />
                  <ContractSummary contract={quote.charge?.contract} />
                  <Feedback error={tr(quote.error)} />
                </>
              )}
              {!guided && (
                <>
                  <Field label={tr('요청사항')}>
                    <textarea
                      maxLength={1000}
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={tr(
                        '상차 위치, 취급 주의사항 등을 적어주세요',
                      )}
                    />
                  </Field>
                  <label className="upload-zone">
                    <FileUp size={24} />
                    <strong>{tr('패킹리스트 · 포장 사진 올리기')}</strong>
                    <span>
                      {tr(
                        '엑셀, CSV, PDF, JPG, PNG, WEBP · 파일당 10MB · 최대 10개',
                      )}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept=".xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => {
                        const f = Array.from(e.target.files || []);
                        if (
                          f.length > 10 ||
                          f.some((x) => x.size > 10 * 1024 * 1024)
                        ) {
                          setError('파일당 10MB, 최대 10개까지 선택하세요.');
                          e.target.value = '';
                          setFiles([]);
                        } else {
                          setFiles(f);
                          setError('');
                        }
                      }}
                    />
                  </label>
                  {files.length > 0 && (
                    <ul className="file-summary">
                      {files.map((f, i) => (
                        <li key={i}>
                          <Check size={14} />
                          {f.name}
                          <span>{(f.size / 1024).toFixed(0)}KB</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </fieldset>
            {guided && step === 3 && (
              <div className="start-review">
                <section>
                  <h4>{tr('출고 업체와 고객')}</h4>
                  <p>
                    {merchants.find((p) => p.id === merchantId)?.name} → {name}{' '}
                    · {phone}
                  </p>
                  <p>{address}</p>
                  <p>
                    {tr('고객 정보 자동저장')} ·{' '}
                    {saveCustomer ? tr('예') : tr('아니요')}
                  </p>
                  <button type="button" onClick={() => goTo(0)}>
                    {tr('수정')}
                  </button>
                </section>
                <section>
                  <h4>
                    {tr('픽업과 입고')} · {zone}
                  </h4>
                  <p>
                    {pickupAddress} · {pickupPhone}
                  </p>
                  <p>
                    {tr('픽업 준비시간')} · {pickupAt.replace('T', ' ')}
                  </p>
                  <p>
                    {tr('입고지')} ·{' '}
                    {data.hubs.find((h) => h.id === hubId)?.name} ·{' '}
                    {tr('입고 마감시간')} · {deadline.replace('T', ' ')}
                  </p>
                  <p>
                    {tr('운송비')} · {fee} {currency}
                  </p>
                  <button type="button" onClick={() => goTo(1)}>
                    {tr('수정')}
                  </button>
                </section>
                <section>
                  <h4>{tr('물량과 패킹')}</h4>
                  <p>
                    {items} · {tr('박스')} × {boxes} · {weight} kg
                  </p>
                  <button type="button" onClick={() => goTo(2)}>
                    {tr('수정')}
                  </button>
                </section>
              </div>
            )}
          </fieldset>
          <div className="form-footer">
            <p>
              <QrCode size={18} /> {boxes || '0'}
              {tr('개 박스의 QR 라벨 자동 발급')}
            </p>
            <div className="button-row">
              {guided && step > 0 && (
                <button
                  className="btn"
                  type="button"
                  disabled={busy}
                  onClick={() => goTo(step - 1)}
                >
                  {tr('이전')}
                </button>
              )}
              {createdId && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCreated(createdId)}
                >
                  {tr('상세 보기')}
                </button>
              )}
              <button
                key={guided ? step : 'full'}
                className="btn primary"
                disabled={
                  busy || !merchantId || !hubId || (!!flight && !!quote.error)
                }
              >
                {busy
                  ? tr('저장 중…')
                  : createdId
                    ? tr('첨부 다시 올리기')
                    : guided && step < 3
                      ? tr('다음')
                      : tr('접수하고 QR 발급')}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
