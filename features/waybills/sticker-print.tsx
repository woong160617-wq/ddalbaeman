'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import {
  stickerSizes,
  type StickerSize,
  type WaybillDetail,
  type StickerCopy,
} from '@/domain/waybills/types';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Choice, Feedback, Field } from '@/components/shared/controls';
import { api, message } from '@/lib/api';
import { renderSticker, type StickerImage } from './render-sticker';
import { deviceStore } from '@/features/offline/storage';
import { PrinterControls } from '@/features/hardware/printer';
export function StickerPrint({ id }: { id: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error: loadError } = useLiveResource<WaybillDetail>(
    `/api/orders/${id}/waybill`,
    false,
  );
  const [size, setSize] = useState<StickerSize>('compact'),
    [copies, setCopies] = useState('pair'),
    [parcel, setParcel] = useState(1),
    [rendered, setRendered] = useState<{
      key: string;
      images: StickerImage[];
      error: string;
    }>({ key: '', images: [], error: '' }),
    [success, setSuccess] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const renderKey = JSON.stringify([data, size, copies, parcel, locale]);
  const images = rendered.key === renderKey ? rendered.images : [];
  const ready = images.length > 0;
  useEffect(() => {
    let live = true;
    const generated: StickerImage[] = [];
    if (
      !data ||
      (!data.revision && !data.legacy) ||
      data.status === 'cancelled'
    )
      return;
    void (async () => {
      try {
        await document.fonts.ready;
        const jobs: {
          copy: StickerCopy;
          parcel?: number;
        }[] =
          copies === 'pair'
            ? [{ copy: 'customer' }, { copy: 'driver' }]
            : copies === 'cargo'
              ? [{ copy: 'cargo', parcel }]
              : [{ copy: copies as StickerCopy }];
        for (const job of jobs)
          generated.push(
            await renderSticker(data, size, job.copy, job.parcel, tr),
          );
        if (live) {
          setRendered({ key: renderKey, images: generated, error: '' });
        } else generated.forEach((i) => URL.revokeObjectURL(i.src));
      } catch (e) {
        generated.forEach((i) => URL.revokeObjectURL(i.src));
        if (live)
          setRendered({ key: renderKey, images: [], error: message(e) });
      }
    })();
    return () => {
      live = false;
      generated.forEach((i) => URL.revokeObjectURL(i.src));
    };
  }, [data, size, copies, parcel, renderKey, tr]);
  async function verify() {
    const current = await api<WaybillDetail>(`/api/orders/${id}/waybill`);
    if (
      current.revision !== data?.revision ||
      current.status === 'cancelled' ||
      (data?.legacy && current.lastMutation !== data.lastMutation)
    )
      throw Error(
        tr('B/L이 변경되었거나 취소되었습니다. 화면을 새로 열어 주세요.'),
      );
  }
  return (
    <main className={`sticker-page sticker-${size}`}>
      <div className="sticker-controls">
        <a className="text-button" href={`/labels/${id}`}>
          {tr('← B/L 확인')}
        </a>
        <h1>{tr('QR 스티커 출력')}</h1>
        <p>
          {tr(
            '접착 라벨지만 사용합니다. 프린터 용지 크기를 아래 규격에 맞추고 배율은 100%, 여백·머리글·바닥글은 끄세요.',
          )}
        </p>
        <Choice
          label={tr('스티커 규격')}
          value={size}
          onChange={(v) => setSize(v as StickerSize)}
          items={Object.entries(stickerSizes).map(([value, s]) => ({
            value,
            label: s.label,
          }))}
        />
        <Choice
          label={tr('출력 대상')}
          value={copies}
          onChange={setCopies}
          items={[
            { value: 'pair', label: tr('고객용 1매 + 기사용 1매') },
            { value: 'customer', label: tr('고객 보관용 1매') },
            { value: 'driver', label: tr('기사 보관용 1매') },
            { value: 'cargo', label: tr('화물 부착용 · 박스 선택') },
          ]}
        />
        {copies === 'cargo' && (
          <Field label={tr('박스번호 · 총 {0}박스', { '0': data?.boxes || 0 })}>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={data?.boxes || 1}
              value={parcel}
              onChange={(e) => {
                const p = Number(e.target.value);
                if (Number.isInteger(p) && p >= 1 && p <= (data?.boxes || 1))
                  setParcel(p);
              }}
            />
          </Field>
        )}
        <Feedback
          success={success}
          error={
            error ||
            (rendered.key === renderKey ? rendered.error : '') ||
            loadError
          }
        />
        {data && !data.revision && !data.legacy && (
          <p className="packing-note">
            {tr('먼저 B/L 내용을 확인하고 발행하세요.')}
          </p>
        )}
        {data?.status === 'cancelled' && (
          <p className="packing-note">
            {tr('취소된 오더는 출력할 수 없습니다.')}
          </p>
        )}
        {data &&
          (data.revision || data.legacy) &&
          data.status !== 'cancelled' && (
            <PrinterControls
              data={data}
              images={images}
              size={size}
              onSize={setSize}
              verify={verify}
            />
          )}
        <button
          className="btn primary"
          disabled={!ready || busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await verify();
              await Promise.all(
                Array.from(
                  document.querySelectorAll<HTMLImageElement>(
                    '.sticker-print-image',
                  ),
                ).map((i) => i.decode()),
              );
              window.print();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? tr('확인 중…') : tr('선택한 스티커 인쇄')}
        </button>
        <p className="help-text">
          <button
            className="btn secondary"
            disabled={!ready || busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                await verify();
                const s = await deviceStore(),
                  m = await s.session();
                s.activate(m.id);
                await s.enqueue(m.id, 'print', {
                  orderId: id,
                  reference: data!.reference,
                  revision: data!.revision,
                  lastMutation: data!.lastMutation,
                  width: stickerSizes[size].width,
                  height: stickerSizes[size].height,
                  images: images.map((i) => ({
                    blob: i.file,
                    filename: i.filename,
                  })),
                });
                setSuccess(
                  '출력 대기열에 저장했습니다. 기사 화면의 대기열에서 확인하세요.',
                );
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr('이 기기 출력 대기열에 저장')}
          </button>
          {tr(
            '휴대폰 인쇄 메뉴에 등록된 프린터로 출력합니다. 전용 앱을 사용하는 프린터는 아래 PNG를 저장하거나 공유해 인쇄하세요. 블루투스 직접 연결은 프린터 모델에 맞는 연동이 필요합니다.',
          )}
        </p>
        {images.map((i) => (
          <div className="sticker-file" key={i.filename}>
            <span>
              {i.copy === 'customer'
                ? tr('고객용')
                : i.copy === 'driver'
                  ? tr('기사용')
                  : tr('화물 {0}번', { '0': i.parcel })}
            </span>
            <a className="btn small" href={i.src} download={i.filename}>
              {tr('PNG 저장')}
            </a>
            <button
              className="btn small"
              onClick={async () => {
                try {
                  if (!navigator.canShare?.({ files: [i.file] }))
                    throw Error(
                      tr('이 기기에서는 PNG 저장 후 프린터 앱에서 여세요.'),
                    );
                  await navigator.share({
                    files: [i.file],
                    title: tr('스티커 B/L'),
                  });
                } catch (e) {
                  if (!(e instanceof DOMException && e.name === 'AbortError'))
                    setError(message(e));
                }
              }}
            >
              {tr('프린터 앱으로 공유')}
            </button>
          </div>
        ))}
      </div>
      <div className="sticker-preview">
        {images.map((i) => (
          // oxlint-disable-next-line next/no-img-element -- Exact canvas pixels and millimetre size must remain unchanged for thermal printing.
          <img
            className="sticker-print-image"
            key={i.filename}
            src={i.src}
            alt={tr('{0}용 QR 스티커', {
              '0':
                i.copy === 'customer'
                  ? tr('고객')
                  : i.copy === 'driver'
                    ? tr('기사')
                    : tr('화물'),
            })}
            style={{
              width: `${stickerSizes[size].width}mm`,
              height: `${stickerSizes[size].height}mm`,
            }}
          />
        ))}
      </div>
    </main>
  );
}
