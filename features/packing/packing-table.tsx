'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { PackingDocument } from '@/domain/packing/types';
export function PackingTable({ document }: { document: PackingDocument }) {
  const { t: tr } = useAppLocale();
  return (
    <div className="packing-tables">
      <details open>
        <summary>
          {tr('박스 정보 ·')}
          {document.boxes.length}
          {tr('박스')}
        </summary>
        <div className="packing-scroll">
          <table>
            <thead>
              <tr>
                <th>{tr('박스')}</th>
                <th>{tr('총중량 kg')}</th>
                <th>{tr('순중량 kg')}</th>
                <th>{tr('가로 × 세로 × 높이 cm')}</th>
              </tr>
            </thead>
            <tbody>
              {document.boxes.map((b) => (
                <tr key={b.parcel}>
                  <td>{b.parcel}</td>
                  <td>{b.grossGrams / 1000}</td>
                  <td>{b.netGrams / 1000}</td>
                  <td>
                    {b.lengthMm / 10} × {b.widthMm / 10} × {b.heightMm / 10}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details open>
        <summary>
          {tr('품목 정보 ·')}
          {document.items.length}
          {tr('행')}
        </summary>
        <div className="packing-scroll">
          <table>
            <thead>
              <tr>
                <th>{tr('박스')}</th>
                <th>{tr('품명 · 품번')}</th>
                <th>{tr('수량')}</th>
                <th>{tr('원산지')}</th>
                <th>{tr('HS코드')}</th>
                {document.trade && (
                  <th>
                    {tr('단가')} · {document.trade.currency}
                  </th>
                )}
                <th>{tr('재질 · 브랜드 · 비고')}</th>
              </tr>
            </thead>
            <tbody>
              {document.items.map((i) => (
                <tr key={i.line}>
                  <td>{i.parcel}</td>
                  <td>
                    {i.description}
                    <small>{i.sku}</small>
                  </td>
                  <td>
                    {i.quantityMilli / 1000} {i.unit}
                  </td>
                  <td>{i.origin || '—'}</td>
                  <td>{i.hsCode || '—'}</td>
                  {document.trade && (
                    <td>{document.trade.prices[i.line - 1] || '—'}</td>
                  )}
                  <td>
                    {[i.material, i.brand, i.remark]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
