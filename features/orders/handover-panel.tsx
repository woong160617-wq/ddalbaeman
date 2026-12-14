'use client';
import { parcelRanges, type Handover } from '@/domain/handover';
import { useAppLocale } from '@/features/i18n/provider';
import { RefreshCw } from 'lucide-react';

export function HandoverPanel({
  report,
  weight,
  refresh,
  busy,
}: {
  report: Handover;
  weight: number;
  refresh: () => void;
  busy: boolean;
}) {
  const { t: tr, locale } = useAppLocale();
  const kg = (grams: number) =>
    (grams / 1000).toLocaleString(locale, { maximumFractionDigits: 3 }) + ' kg';
  const packing = report.state === 'checked' ? report.packing : undefined;
  return (
    <section className="handover">
      <header>
        <h3>{tr('박스 인계 대조')}</h3>
        <button type="button" className="btn" disabled={busy} onClick={refresh}>
          <RefreshCw size={15} />
          {tr('새로고침')}
        </button>
      </header>
      {report.state === 'review' ? (
        <p role="alert">
          {tr(
            '오더와 스캔 기록이 다릅니다. 새로고침 후 박스 번호를 확인하세요.',
          )}
        </p>
      ) : (
        <>
          {report.awaitingPickup.length > 0 && (
            <div className="handover-row">
              <b>{tr('미인수 {0}박스', { 0: report.awaitingPickup.length })}</b>
              <span>#{parcelRanges(report.awaitingPickup)}</span>
            </div>
          )}
          {report.awaitingReceipt.length > 0 && (
            <div className="handover-row">
              <b>
                {tr('인수 후 미입고 {0}박스', {
                  0: report.awaitingReceipt.length,
                })}
              </b>
              <span>#{parcelRanges(report.awaitingReceipt)}</span>
            </div>
          )}
          {!report.awaitingPickup.length && !report.awaitingReceipt.length && (
            <strong>{tr('입고 완료')}</strong>
          )}
        </>
      )}
      {packing?.state === 'missing' && <p>{tr('패킹 미등록')}</p>}
      {packing?.state === 'review' && (
        <p role="alert">{tr('패킹의 박스 번호와 총중량을 확인하세요.')}</p>
      )}
      {packing?.state === 'checked' && (
        <>
          <div className="handover-row">
            <span>{tr('패킹 중량 · 입고분 / 전체')}</span>
            <b>
              {kg(packing.receivedGrams)} / {kg(packing.grossGrams)}
            </b>
          </div>
          {Math.abs(packing.differenceGrams) > 1 && (
            <p className="handover-difference">
              {tr('접수 {0} 대비 패킹 차이 {1} · 운임 유지', {
                0: kg(Math.round(weight * 1000)),
                1:
                  (packing.differenceGrams > 0 ? '+' : '') +
                  kg(packing.differenceGrams),
              })}
            </p>
          )}
        </>
      )}
    </section>
  );
}
