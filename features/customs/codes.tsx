'use client';
import { useState } from 'react';
import { candidates, hsLookup } from '@/domain/customs/classify';
import type { PackingItem } from '@/domain/packing/types';
import type { CustomsValue } from '@/domain/customs/types';
import { useAppLocale } from '@/features/i18n/provider';
export function Codes({
  item,
  from,
  to,
  value,
  change,
}: {
  item: PackingItem;
  from: string;
  to: string;
  value: CustomsValue;
  change: (v: CustomsValue) => void;
}) {
  const { t } = useAppLocale(),
    [name, setName] = useState(item.description),
    [material, setMaterial] = useState(item.material);
  return (
    <div className="customs-codes">
      <details>
        <summary>{t('품명·성분으로 찾기')}</summary>
        <label>
          {t('품명')}
          <input
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          {t('재질·성분')}
          <input
            maxLength={100}
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
          />
        </label>
        <small>{t('검색용입니다. 원본 패킹은 바뀌지 않습니다.')}</small>
      </details>
      {(['exportCode', 'importCode'] as const).map((k) => {
        const exp = k === 'exportCode',
          country = exp ? from : to,
          codes = candidates(name, material, country, exp);
        return (
          <div key={k}>
            <label>
              {country} · {t(exp ? '수출' : '수입')}
              {country === 'US' ? (exp ? ' Schedule B' : ' HTSUS') : ''}
              <input
                inputMode="numeric"
                maxLength={10}
                value={value[k] || ''}
                onChange={(e) => change({ ...value, [k]: e.target.value })}
              />
            </label>
            {codes.map((code) => (
              <button
                className="btn"
                key={code}
                type="button"
                onClick={() => {
                  if (
                    !value[k] ||
                    value[k] === code ||
                    window.confirm(t('입력한 코드를 변경할까요?'))
                  )
                    change({
                      ...value,
                      [k]: code,
                      hsCode: value.hsCode || code.slice(0, 6),
                    });
                }}
              >
                {t('후보')} {code}
              </button>
            ))}
            {!codes.length && <small>{t('추가 정보 필요')}</small>}{' '}
            <a
              target="_blank"
              rel="noreferrer"
              className="text-button"
              href={hsLookup(country, exp, codes.at(-1) || value.hsCode)}
            >
              {t('공식 조회')} ↗
            </a>
          </div>
        );
      })}
    </div>
  );
}
