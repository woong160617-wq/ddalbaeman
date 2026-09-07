'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Field, Feedback } from '@/components/shared/controls';
import { Checkbox } from '@/components/ui/checkbox';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { DirectoryPicker } from '@/features/costs/shared';
import { formatTime } from '@/domain/orders';
import { formatMoney, type Currency } from '@/domain/money';
import type { MovePreview } from '@/domain/consols/types';
import { post, message } from '@/lib/api';
import { OrderPicker } from './order-picker';
import { CapacityTotal } from '@/features/capacity/summary';
function TargetPicker({
  source,
  value,
  onChange,
}: {
  source: string;
  value: {
    id: string;
    name: string;
  };
  onChange: (v: { id: string; name: string }) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0);
  const { data, error } = useBillingResource<{
    rows: {
      id: string;
      code: string;
      departureAt: string;
      timezone: string;
    }[];
    hasMore: boolean;
  }>(
    source && !value.id
      ? '/api/rollovers/targets?' +
          new URLSearchParams({ sourceFlightId: source, q, page: String(page) })
      : null,
  );
  return (
    <div className="cost-picker">
      <h3>{tr('이월할 다음 항편')}</h3>
      <p className="billing-hint">
        {tr('같은 경로·입고지에서 이후 출발하는 접수 중 항편을 표시합니다.')}
      </p>
      {value.id ? (
        <div className="cost-selected">
          {value.name}
          <button
            type="button"
            className="btn secondary"
            onClick={() => onChange({ id: '', name: '' })}
          >
            {tr('다시 선택')}
          </button>
        </div>
      ) : (
        <>
          <input
            aria-label={tr('다음 항편 검색')}
            placeholder={tr('항편 코드 검색')}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
          <Feedback error={tr(error)} />
          <div className="cost-picker-results">
            {data?.rows.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() =>
                  onChange({
                    id: f.id,
                    name:
                      f.code +
                      ' · ' +
                      formatTime(f.departureAt, f.timezone, locale),
                  })
                }
              >
                {f.code} · {formatTime(f.departureAt, f.timezone, locale)}
              </button>
            ))}
          </div>
          {data && !data.rows.length && (
            <p>
              {tr(
                '이월 가능한 항편이 없습니다. 항편 관리에서 다음 일정을 먼저 등록하세요.',
              )}
            </p>
          )}
          <div className="cost-pages">
            <button
              type="button"
              className="btn secondary"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              {tr('이전')}
            </button>
            <span>
              {page + 1}
              {tr('페이지')}
            </span>
            <button
              type="button"
              className="btn secondary"
              disabled={!data?.hasMore}
              onClick={() => setPage(page + 1)}
            >
              {tr('다음')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export function MoveForm({
  initialFlightId = '',
  initialOrders = [],
  onDone,
}: {
  initialFlightId?: string;
  initialOrders?: string[];
  onDone: () => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [source, setSource] = useState({
      id: initialFlightId,
      name: tr('선택한 콘솔의 원항편'),
    }),
    [target, setTarget] = useState({ id: '', name: '' }),
    [orders, setOrders] = useState(initialOrders),
    [reason, setReason] = useState(''),
    [offload, setOffload] = useState(false),
    [preview, setPreview] = useState<MovePreview | null>(null),
    [requestId] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const input = {
        sourceFlightId: source.id,
        targetFlightId: target.id,
        orderIds: orders,
        reason,
        offloadConfirmed: offload,
        requestId,
      };
      if (preview) {
        await post('/api/rollovers', {
          ...input,
          action: 'move',
          previewToken: preview.token,
        });
        onDone();
      } else
        setPreview(
          await post<MovePreview>('/api/rollovers', {
            ...input,
            action: 'preview',
          }),
        );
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
        void submit();
      }}
    >
      <fieldset disabled={busy} className="cost-form">
        <div className="cost-grid">
          <DirectoryPicker
            kind="flight"
            value={source}
            onChange={(v) => {
              setSource(v);
              setTarget({ id: '', name: '' });
              setOrders([]);
              setPreview(null);
            }}
          />
          <TargetPicker
            key={source.id}
            source={source.id}
            value={target}
            onChange={(v) => {
              setTarget(v);
              setPreview(null);
            }}
          />
        </div>
        <OrderPicker
          key={source.id}
          flightId={source.id}
          selected={orders}
          onChange={(v) => {
            setOrders(v);
            setPreview(null);
          }}
        />
        <Field label={tr('이월 사유')}>
          <textarea
            required
            maxLength={1000}
            placeholder={tr('예: 공간 부족으로 미탑재, 다음 항편으로 재편성')}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setPreview(null);
            }}
          />
        </Field>
        <label className="consol-check">
          <Checkbox
            checked={offload}
            onCheckedChange={(v) => {
              setOffload(v);
              setPreview(null);
            }}
          />{' '}
          {tr('선택 화물이 미탑재 또는 하기되어 출발지에 있음을 확인했습니다.')}
        </label>
        <p className="billing-hint">
          {tr(
            '기존 콘솔에서는 선택 하우스를 제외하고 편성을 재개합니다. 새 항편에서는 미편성 상태가 되며 다시 콘솔에 추가할 수 있습니다. 운임·계약·발행 정산서·기존 지급 기록은 유지합니다. 최초 이월 직전의 마감을 정산월 기준으로 보관합니다.',
          )}
        </p>
        {preview && (
          <section className="cost-preview">
            <h3>
              {preview.source.code} → {preview.target.code} ·{' '}
              {preview.orders.length}
              {tr('건')}
            </h3>
            <p>
              {tr('새 입고 마감')}{' '}
              {formatTime(
                preview.target.cutoffAt,
                preview.target.timezone,
                locale,
              )}
            </p>
            <div className="cost-grid">
              <CapacityTotal
                title="대상 항편 현재 예약"
                total={preview.capacity.current}
                limit={preview.capacity.limit}
              />
              <CapacityTotal
                title="이월 후 예상 예약"
                total={preview.capacity.projected}
                limit={preview.capacity.limit}
              />
            </div>
            <p>
              {tr('마스터:')}
              {preview.sourceMaster || tr('미등록')} →{' '}
              {preview.targetMaster || tr('등록 전 · 등록 시 자동 연결')}
            </p>
            <p>
              {tr('기존 정산서')}
              {preview.invoiceCount}
              {tr('개 · 대상 항편 경고')} {preview.alertCount}
              {tr('개')}
            </p>
            <p>
              {tr(
                '배부 원가 전표는 보존하고 화물의 손익을 새 운송항편에서 집계합니다. 미배부 원가는 원래 항편에 남습니다.',
              )}
            </p>
            {preview.costs.map((c) => (
              <p key={c.currency}>
                {tr('연결 원가')}
                {c.count}
                {tr('개 ·')}{' '}
                {formatMoney(c.amount, c.currency as Currency, locale)} (
                {c.currency})
              </p>
            ))}
            <div className="billing-table-wrap">
              <table className="billing-table">
                <thead>
                  <tr>
                    <th>{tr('하우스')}</th>
                    <th>{tr('화주')}</th>
                    <th>{tr('박스')}</th>
                    <th>{tr('제외할 기존 콘솔')}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.orders.map((o) => (
                    <tr key={o.id}>
                      <td>{o.reference}</td>
                      <td>{o.merchantName}</td>
                      <td>{o.boxes}</td>
                      <td>{o.consolNumber || tr('미편성')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <Feedback error={tr(error)} />
        <div className="billing-toolbar">
          {preview && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setPreview(null)}
            >
              {tr('다시 확인')}
            </button>
          )}
          <button
            className="btn primary"
            type="submit"
            disabled={!source.id || !target.id || !orders.length || !offload}
          >
            {busy
              ? tr('처리 중…')
              : preview
                ? tr('확인한 항편 이월 확정')
                : tr('이월 내용 미리보기')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
