'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { ConsolOrder } from '@/domain/consols/types';
import { Pages } from '@/features/costs/shared';
export function OrderPicker({
  flightId,
  selected,
  onChange,
  available = false,
}: {
  flightId: string;
  selected: string[];
  onChange: (ids: string[]) => void;
  available?: boolean;
}) {
  const { t: tr } = useAppLocale();
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0);
  const { data, error } = useBillingResource<{
    rows: ConsolOrder[];
    total: number;
  }>(
    flightId
      ? '/api/consols/candidates?' +
          new URLSearchParams({
            flightId,
            q,
            page: String(page),
            available: available ? '1' : '0',
          })
      : null,
  );
  return (
    <section className="consol-picker">
      <div className="billing-toolbar">
        <input
          aria-label={tr('콘솔 오더 검색')}
          placeholder={tr('운송장 번호 · 화주명 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <strong>
          {tr('선택')}
          {selected.length}
          {tr('/ 100건')}
        </strong>
        <button
          type="button"
          className="btn secondary"
          onClick={() => onChange([])}
        >
          {tr('선택 해제')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      {!flightId ? (
        <p>{tr('원항편을 먼저 선택하세요.')}</p>
      ) : !data && !error ? (
        <p>{tr('오더를 불러오는 중…')}</p>
      ) : null}
      <div className="cost-candidates">
        {data?.rows.map((o) => {
          const blocked =
            !!o.deliveryId ||
            (!available &&
              (o.consolStatus === 'loaded' || !!o.pendingMeasurement));
          return (
            <label key={o.id}>
              <Checkbox
                disabled={
                  blocked ||
                  (!selected.includes(o.id) && selected.length >= 100)
                }
                checked={selected.includes(o.id)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...selected, o.id]
                      : selected.filter((id) => id !== o.id),
                  )
                }
              />
              <span>
                {o.reference} · {o.merchantName}
                <small>
                  {o.boxes}
                  {tr('박스 ·')}
                  {o.receivedCount}
                  {tr('박스 입고 ·')} {o.consolNumber || tr('미편성')} ·{' '}
                  {o.packingRevision ? tr('패킹 등록') : tr('패킹 필요')}
                  {blocked ? tr(' · 탑재/배송/실측 상태 확인 필요') : ''}
                </small>
              </span>
            </label>
          );
        })}
      </div>
      {data && !data.rows.length && (
        <p className="empty-small">{tr('선택 조건의 오더가 없습니다.')}</p>
      )}
      <Pages page={page} total={data?.total || 0} onChange={setPage} />
    </section>
  );
}
