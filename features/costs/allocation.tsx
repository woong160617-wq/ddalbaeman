'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Feedback } from '@/components/shared/controls';
import { Checkbox } from '@/components/ui/checkbox';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { AllocationInput, AllocationMethod } from '@/domain/costs/types';
import { allocationMethods } from '@/domain/costs/types';
import { Pages } from './shared';
export const defaultAllocation: AllocationInput = {
  method: 'weight',
  scope: 'flight',
  orderIds: [],
};
export function AllocationEditor({
  flightId,
  value,
  onChange,
}: {
  flightId: string;
  value: AllocationInput;
  onChange: (v: AllocationInput) => void;
}) {
  const { t: tr } = useAppLocale();
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0);
  const { data, error } = useBillingResource<{
    rows: {
      id: string;
      reference: string;
      merchantName: string;
      boxes: number;
    }[];
    total: number;
  }>(
    flightId && value.scope === 'selected'
      ? '/api/costs/candidates?' +
          new URLSearchParams({ flightId, q, page: String(page) })
      : null,
  );
  return (
    <section className="cost-section">
      <h3>{tr('원가 배부 기준')}</h3>
      <Choice
        label={tr('배부 방식')}
        value={value.method}
        items={allocationMethods}
        onChange={(v) =>
          onChange({
            method: v as AllocationMethod,
            scope:
              v === 'direct'
                ? 'selected'
                : v === 'unallocated'
                  ? 'flight'
                  : value.scope,
            orderIds:
              v === 'unallocated'
                ? []
                : v === 'direct'
                  ? value.orderIds.slice(0, 1)
                  : value.orderIds,
          })
        }
      />
      {value.method !== 'direct' && value.method !== 'unallocated' && (
        <Choice
          label={tr('배부 대상')}
          value={value.scope}
          items={[
            { value: 'flight', label: tr('항편 전체 오더') },
            { value: 'selected', label: tr('선택한 오더만') },
          ]}
          onChange={(v) =>
            onChange({
              ...value,
              scope: v as AllocationInput['scope'],
              orderIds: [],
            })
          }
        />
      )}
      <p className="billing-hint">
        {tr(
          '실중량은 마지막 승인 실측을 사용하며, 실측이 없으면 접수 중량을 사용합니다. 저장 시점의 배부를 보관하며 이후 물량이 늘어도 자동으로 바뀌지 않습니다. 최대 1,000건을 선택할 수 있습니다.',
        )}
      </p>
      {value.method === 'unallocated' && (
        <p>
          {tr(
            '화주 손익에 배부하지 않고 항편 공통 비용으로 보관합니다. 나중에 오더를 지정해 배부할 수 있습니다.',
          )}
        </p>
      )}
      {value.scope === 'selected' && (
        <>
          <div className="billing-toolbar">
            <input
              aria-label={tr('배부 오더 검색')}
              placeholder={tr('오더 번호 또는 화주명')}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
            <span>
              {tr('선택')}
              {value.orderIds.length}
              {tr('건')}
            </span>
            <button
              type="button"
              className="btn secondary"
              onClick={() => onChange({ ...value, orderIds: [] })}
            >
              {tr('선택 해제')}
            </button>
          </div>
          <Feedback error={tr(error)} />
          {!flightId ? (
            <p>{tr('항편을 먼저 선택하세요.')}</p>
          ) : !data && !error ? (
            <p>{tr('오더를 불러오는 중…')}</p>
          ) : null}
          <div className="cost-candidates">
            {data?.rows.map((o) => (
              <label key={o.id}>
                <Checkbox
                  checked={value.orderIds.includes(o.id)}
                  onCheckedChange={(checked) =>
                    onChange({
                      ...value,
                      orderIds: checked
                        ? value.method === 'direct'
                          ? [o.id]
                          : value.orderIds.length < 1000
                            ? [...value.orderIds, o.id]
                            : value.orderIds
                        : value.orderIds.filter((id) => id !== o.id),
                    })
                  }
                />
                <span>
                  {o.reference}
                  <small>
                    {o.merchantName} · {o.boxes}
                    {tr('박스')}
                  </small>
                </span>
              </label>
            ))}
          </div>
          {data && !data.rows.length && <p>{tr('배부할 오더가 없습니다.')}</p>}
          <Pages page={page} total={data?.total || 0} onChange={setPage} />
        </>
      )}
    </section>
  );
}
