'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Feedback } from '@/components/shared/controls';
import { useBillingResource } from '@/hooks/use-billing-resource';
import type { CostAllocation, AllocationMethod } from '@/domain/costs/types';
import { allocationMethods, costCategories } from '@/domain/costs/types';
import { formatMoney, type Currency } from '@/domain/money';
export const categoryLabel = (v: string) =>
  costCategories.find((c) => c.value === v)?.label || v;
export const methodLabel = (v: string) =>
  allocationMethods.find((c) => c.value === v)?.label || v;
export function Pages({
  page,
  total,
  size = 50,
  onChange,
}: {
  page: number;
  total: number;
  size?: number;
  onChange: (page: number) => void;
}) {
  const { t: tr } = useAppLocale();
  return (
    <div className="cost-pages">
      <button
        type="button"
        className="btn secondary"
        disabled={!page}
        onClick={() => onChange(page - 1)}
      >
        {tr('이전')}
      </button>
      <span>
        {page + 1} / {Math.max(1, Math.ceil(total / size))} · {total}
        {tr('건')}
      </span>
      <button
        type="button"
        className="btn secondary"
        disabled={(page + 1) * size >= total}
        onClick={() => onChange(page + 1)}
      >
        {tr('다음')}
      </button>
    </div>
  );
}
export function DirectoryPicker({
  kind,
  value,
  onChange,
  optional = false,
}: {
  kind: 'flight' | 'supplier';
  value: {
    id: string;
    name: string;
  };
  onChange: (v: { id: string; name: string }) => void;
  optional?: boolean;
}) {
  const { t: tr } = useAppLocale();
  const [q, setQ] = useState(''),
    [page, setPage] = useState(0);
  const { data, error } = useBillingResource<{
    rows?: {
      id: string;
      name: string;
    }[];
    flights?: {
      id: string;
      code: string;
      origin: string;
      destination: string;
      departureAt: string;
    }[];
    total?: number;
    totalCount?: number;
  }>(
    value.id
      ? null
      : kind === 'supplier'
        ? '/api/costs/suppliers?' +
          new URLSearchParams({ active: '1', q, page: String(page) })
        : '/api/flights?' + new URLSearchParams({ q, page: String(page) }),
  );
  const rows =
    kind === 'supplier'
      ? data?.rows || []
      : (data?.flights || []).map((f) => ({
          id: f.id,
          name:
            f.code +
            ' · ' +
            f.origin +
            ' → ' +
            f.destination +
            ' · ' +
            f.departureAt.slice(0, 10),
        }));
  return (
    <div className="cost-picker">
      <strong>
        {kind === 'flight' ? tr('항편') : tr('공급처')}
        {optional ? tr(' 필터 · 미선택 시 전체') : ''}
      </strong>
      {value.id ? (
        <div className="cost-selected">
          <span>{value.name}</span>
          <button
            type="button"
            className="btn secondary"
            onClick={() => onChange({ id: '', name: '' })}
          >
            {tr('변경')}
            {optional ? tr(' / 해제') : ''}
          </button>
        </div>
      ) : (
        <>
          <input
            aria-label={kind === 'flight' ? tr('항편 검색') : tr('공급처 검색')}
            placeholder={
              kind === 'flight'
                ? tr('항편 코드 또는 공항 검색')
                : tr('공급처명 검색')
            }
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
          <Feedback error={tr(error)} />
          {!data && !error && <p>{tr('목록을 불러오는 중…')}</p>}
          <div className="cost-picker-results">
            {rows.map((r) => (
              <button type="button" key={r.id} onClick={() => onChange(r)}>
                {r.name}
              </button>
            ))}
          </div>
          {data && !rows.length && (
            <p>
              {kind === 'supplier'
                ? tr(
                    '등록된 공급처가 없습니다. 공급처 관리에서 먼저 등록하세요.',
                  )
                : tr('검색 결과가 없습니다.')}
            </p>
          )}
          <Pages
            page={page}
            total={data?.total ?? data?.totalCount ?? 0}
            size={kind === 'flight' ? 30 : 50}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
export function AllocationTable({
  rows,
  currency,
  method,
}: {
  rows: CostAllocation[];
  currency: Currency;
  method: AllocationMethod;
}) {
  const { t: tr, locale } = useAppLocale();
  return (
    <div className="billing-table-wrap">
      <table className="billing-table">
        <thead>
          <tr>
            <th>{tr('화주 / 오더')}</th>
            <th>
              {tr('배부 기준')}
              {method === 'weight'
                ? ' (kg)'
                : method === 'boxes'
                  ? tr(' (박스)')
                  : ''}
            </th>
            <th>
              {tr('배부 금액 ·')}
              {currency}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.position}>
              <td>
                {r.merchantName}
                <small>{r.reference || tr('항편 공통 · 미배부')}</small>
              </td>
              <td>{r.basis}</td>
              <td>{formatMoney(r.amount, currency, locale)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={2}>{tr('배부 합계')}</th>
            <td>
              {formatMoney(
                rows.reduce((n, r) => n + r.amount, 0),
                currency,
                locale,
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
