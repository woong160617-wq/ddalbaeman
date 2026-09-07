'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Image from 'next/image';
import { useAppLocale } from '@/features/i18n/provider';
import { api, message } from '@/lib/api';
import { Feedback } from '@/components/shared/controls';
import { binQr, type WarehouseBin } from '@/domain/warehouse';
export function WarehouseLabels() {
  const { t: tr } = useAppLocale(),
    [bin, setBin] = useState<WarehouseBin | null>(null),
    [src, setSrc] = useState(''),
    [ready, setReady] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const p = new URLSearchParams(location.search),
          data = await api<{ bins: WarehouseBin[] }>(
            '/api/warehouse?hubId=' + encodeURIComponent(p.get('hubId') || ''),
          );
        const row = data.bins.find((b) => b.id === p.get('binId'));
        if (!row) throw new Error('선반을 찾을 수 없습니다.');
        const image = await QRCode.toDataURL(binQr(row.qrToken), {
          width: 256,
          margin: 2,
          errorCorrectionLevel: 'M',
        });
        if (alive) {
          setBin(row);
          setSrc(image);
        }
      } catch (e) {
        if (alive) setError(message(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return (
    <main className="warehouse-label-page">
      <style>{`@page{size:60mm 40mm;margin:0}.warehouse-label-page{padding:24px}.warehouse-bin-label{width:60mm;height:40mm;padding:3mm;box-sizing:border-box;border:1px solid #ccc;display:flex;align-items:center;gap:2mm;background:white;color:black}.warehouse-bin-label img{width:27mm;height:27mm}.warehouse-bin-label strong{font-size:17px;overflow-wrap:anywhere}.warehouse-bin-label p{font-size:12px;overflow-wrap:anywhere}@media print{html,body,.warehouse-label-page{padding:0!important;margin:0!important;background:white}.warehouse-label-toolbar{display:none!important}.warehouse-bin-label{border:0;break-inside:avoid}}`}</style>
      <div className="warehouse-label-toolbar">
        <h1>{tr('선반 QR 스티커')}</h1>
        <p>
          {tr(
            '60 × 40mm 스티커입니다. 프린터에서 실제 크기·여백 없음으로 선택하세요.',
          )}
        </p>
        <Feedback error={error} />
        <button
          className="btn primary"
          disabled={!ready || !bin}
          onClick={() => window.print()}
        >
          {tr('스티커 인쇄')}
        </button>
      </div>
      {bin && (
        <article className="warehouse-bin-label">
          <Image width={256} height={256} unoptimized src={src} alt={tr('선반 QR')} onLoad={() => setReady(true)} />
          <div>
            <strong>{bin.code}</strong>
            <p>{bin.name}</p>
          </div>
        </article>
      )}
    </main>
  );
}
