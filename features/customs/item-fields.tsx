'use client';
import { Codes } from './codes';
import { useState } from 'react';
import type { PackingDocument } from '@/domain/packing/types';
import type { CustomsValue } from '@/domain/customs/types';
import type { Currency } from '@/domain/money';
import { useAppLocale } from '@/features/i18n/provider';
export function CustomsItemFields({
  packing,
  values,
  currency,
  onChange,
}: {
  packing: PackingDocument;
  values: CustomsValue[];
  currency: Currency;
  onChange: (v: CustomsValue[]) => void;
}) {
  const { t: tr } = useAppLocale(),
    [page, setPage] = useState(0),
    change = (
      line: number,
      k: keyof Omit<CustomsValue, 'line'>,
      value: string,
    ) =>
      onChange(values.map((v) => (v.line === line ? { ...v, [k]: value } : v)));
  return (
    <section>
      <h3>
        {tr('패킹 품목 가액')} · {currency}
      </h3>
      <p>
        {tr(
          '품명·수량·단위는 패킹 원본을 사용합니다. 단가는 소수 6자리까지, 품목 총액은 통화 최소 단위로 반올림합니다.',
        )}
      </p>
      {packing.trade && (
        <p className="notice warning">
          {tr('HS 후보는 참고용입니다. 용도·세부 재질·현지 세번을 확인하세요.')}
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {[
                '품목',
                '박스',
                '품명',
                '수량',
                '단가',
                '원산지',
                'HS코드',
                ...(packing.trade ? ['국가별 코드'] : []),
              ].map((k) => (
                <th key={k}>{tr(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {packing.items.slice(page * 25, (page + 1) * 25).map((i) => {
              const v = values.find((v) => v.line === i.line)!;
              return (
                <tr key={i.line}>
                  <td>
                    {i.line} · {i.sku}
                  </td>
                  <td>{i.parcel}</td>
                  <td>{i.description}</td>
                  <td>
                    {i.quantityMilli / 1000} {i.unit}
                  </td>
                  <td>
                    <input
                      aria-label={tr('품목 단가') + ' ' + i.line}
                      inputMode="decimal"
                      maxLength={30}
                      value={v.unitValue}
                      onChange={(e) =>
                        change(i.line, 'unitValue', e.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={tr('원산지') + ' ' + i.line}
                      maxLength={2}
                      value={v.origin}
                      onChange={(e) =>
                        change(i.line, 'origin', e.target.value.toUpperCase())
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={'HS ' + i.line}
                      inputMode="numeric"
                      maxLength={10}
                      value={v.hsCode}
                      onChange={(e) => change(i.line, 'hsCode', e.target.value)}
                    />
                  </td>
                  {packing.trade && (
                    <td>
                      <Codes
                        item={i}
                        from={packing.trade.from}
                        to={packing.trade.to}
                        value={v}
                        change={(next) =>
                          onChange(
                            values.map((x) => (x.line === i.line ? next : x)),
                          )
                        }
                      />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="button-row">
        <button
          className="btn"
          type="button"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          {tr('이전')}
        </button>
        <span>
          {page + 1} / {Math.ceil(packing.items.length / 25)}
        </span>
        <button
          className="btn"
          type="button"
          disabled={(page + 1) * 25 >= packing.items.length}
          onClick={() => setPage(page + 1)}
        >
          {tr('다음')}
        </button>
      </div>
    </section>
  );
}
