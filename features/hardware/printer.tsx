'use client';
import { useEffect, useRef, useState } from 'react';
import type { HardwareProfile, PrintJob } from '@/domain/hardware/types';
import type { WaybillDetail, StickerSize } from '@/domain/waybills/types';
import type { StickerImage } from '@/features/waybills/render-sticker';
import { directAdapter } from '@/domain/hardware/validation';
import { rasterZpl } from '@/domain/hardware/zpl';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback } from '@/components/shared/controls';
import { post, patch, message } from '@/lib/api';
import { HardwareSelector } from './selector';
import { connectHardware } from './adapters';
import type { HardwareConnection } from './adapters/types';
async function imageCommand(file: File) {
  const bitmap = await createImageBitmap(file),
    canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw Error('스티커 이미지를 읽을 수 없습니다.');
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return rasterZpl(
    ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    canvas.width,
    canvas.height,
  );
}
function PrinterSession({
  profile,
  data,
  images,
  size,
  verify,
}: {
  profile: HardwareProfile;
  data: WaybillDetail;
  images: StickerImage[];
  size: StickerSize;
  verify: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale(),
    connection = useRef<HardwareConnection | null>(null),
    controller = useRef<AbortController | null>(null),
    generation = useRef(0),
    [connected, setConnected] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [progress, setProgress] = useState(0),
    [job, setJob] = useState<PrintJob | null>(null),
    [confirmed, setConfirmed] = useState(false);
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
      void connection.current?.close().catch(() => {});
    },
    [],
  );
  const direct = directAdapter(profile.adapter),
    ready = images.length > 0 && size === profile.config.size;
  async function status(
    j: PrintJob,
    state: 'sent' | 'uncertain' | 'confirmed',
    note = '',
  ) {
    const r = await patch<{ revision: string }>('/api/hardware/prints', {
      id: j.id,
      requestId: crypto.randomUUID(),
      revision: j.revision,
      status: state,
      note,
      confirmed: state === 'confirmed',
    });
    const next = { ...j, status: state, revision: r.revision };
    setJob(next);
    return next;
  }
  return (
    <div>
      <p>
        {profile.name} · {profile.model || tr('모델 미등록')} ·{' '}
        {tr('설정 저장은 실물 검증 완료를 의미하지 않습니다.')}
      </p>
      <Feedback error={tr(error)} />
      {direct && (
        <div className="button-row">
          <button
            type="button"
            className="btn"
            disabled={busy || connected}
            onClick={async () => {
              setBusy(true);
              setError('');
              const current = generation.current;
              try {
                const c = await connectHardware(profile);
                if (current !== generation.current) {
                  await c.close();
                  return;
                }
                connection.current = c;
                setConnected(true);
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr('프린터 연결')}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || !connected}
            onClick={async () => {
              await connection.current?.close().catch(() => {});
              connection.current = null;
              setConnected(false);
            }}
          >
            {tr('연결 해제')}
          </button>
        </div>
      )}
      <div className="button-row">
        <button
          type="button"
          className="btn primary"
          disabled={busy || !ready || (direct && !connected)}
          onClick={async () => {
            setBusy(true);
            setError('');
            setProgress(0);
            setConfirmed(false);
            controller.current = new AbortController();
            let prepared: PrintJob | null = null;
            try {
              await verify();
              const r = await post<{ job: PrintJob }>('/api/hardware/prints', {
                requestId: crypto.randomUUID(),
                orderId: data.orderId,
                profileId: profile.id,
                profileRevision: profile.revision,
                waybillRevision: data.revision,
                lastMutation: data.lastMutation,
                copies: images.length,
              });
              prepared = r.job;
              setJob(prepared);
              if (prepared.status !== 'prepared')
                throw Error(
                  '이미 전송한 작업입니다. 실제 출력물을 확인하세요.',
                );
              if (direct) {
                const commands = await Promise.all(
                    images.map((i) => imageCommand(i.file)),
                  ),
                  length = commands.reduce((n, b) => n + b.length, 0);
                await verify();
                let sent = 0;
                for (const command of commands) {
                  await connection.current!.write(
                    command,
                    controller.current.signal,
                    (n) => setProgress(Math.floor(((sent + n) * 100) / length)),
                  );
                  sent += command.length;
                }
              } else if (profile.adapter === 'vendor_app') {
                const files = images.map((i) => i.file);
                if (!navigator.canShare?.({ files }))
                  throw Error(
                    '이 기기에서는 PNG 저장 후 프린터 앱에서 여세요.',
                  );
                await navigator.share({ files, title: tr('스티커 B/L') });
              } else {
                await Promise.all(
                  Array.from(
                    document.querySelectorAll<HTMLImageElement>(
                      '.sticker-print-image',
                    ),
                  ).map((i) => i.decode()),
                );
                window.print();
              }
              prepared = await status(
                prepared,
                'sent',
                direct
                  ? '장비 전송 완료 · 출력 확인 전'
                  : profile.adapter === 'vendor_app'
                    ? '공유 완료 · 출력 확인 전'
                    : '시스템 인쇄 요청 · 출력 확인 전',
              );
            } catch (e) {
              setError(message(e));
              if (prepared) {
                try {
                  await status(prepared, 'uncertain', message(e).slice(0, 500));
                } catch {
                  setError(
                    message(e) +
                      ' · ' +
                      tr(
                        '출력 기록 저장을 확인하지 못했습니다. 장비 설정의 작업 이력에서 확인하세요.',
                      ),
                  );
                }
              }
              if (direct) {
                await connection.current?.close().catch(() => {});
                connection.current = null;
                setConnected(false);
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          {tr('선택 장비로 출력 요청')}
        </button>
        {busy && direct && (
          <button
            type="button"
            className="btn"
            onClick={() => controller.current?.abort()}
          >
            {tr('전송 중지')}
          </button>
        )}
        {direct && (
          <button
            type="button"
            className="btn"
            disabled={!ready || busy}
            onClick={async () => {
              setError('');
              try {
                await verify();
                const commands = await Promise.all(
                    images.map((i) => imageCommand(i.file)),
                  ),
                  blob = new Blob(
                    commands.map((b) => b as BlobPart),
                    { type: 'application/octet-stream' },
                  ),
                  url = URL.createObjectURL(blob),
                  a = document.createElement('a');
                a.href = url;
                a.download = data.reference + '.zpl';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              } catch (e) {
                setError(message(e));
              }
            }}
          >
            {tr('ZPL 파일 저장')}
          </button>
        )}
      </div>
      {busy && direct && (
        <progress aria-label={tr('전송 진행')} value={progress} max={100} />
      )}
      {job && (
        <div>
          <p>
            {tr('출력 기록')} ·{' '}
            {tr(
              job.status === 'confirmed'
                ? '실물 확인 완료'
                : job.status === 'sent'
                  ? '전송됨 · 실물 확인 전'
                  : job.status === 'uncertain'
                    ? '전송 결과 불확실'
                    : '출력 준비',
            )}{' '}
            · {job.id.slice(0, 8)}
          </p>
          {job.status !== 'confirmed' && (
            <>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                {tr('모든 스티커의 내용·QR·매수를 실물로 확인했습니다.')}
              </label>
              <button
                className="btn"
                type="button"
                disabled={!confirmed || busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await status(job, 'confirmed');
                  } catch (e) {
                    setError(message(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {tr('실물 출력 확인 기록')}
              </button>
            </>
          )}
        </div>
      )}
      <p className="help-text">
        {tr(
          '전송 중단·시간 초과 시 자동 재출력하지 않습니다. 실제 라벨과 장비 대기열을 먼저 확인하세요.',
        )}
      </p>
    </div>
  );
}
export function PrinterControls({
  data,
  images,
  size,
  onSize,
  verify,
}: {
  data: WaybillDetail;
  images: StickerImage[];
  size: StickerSize;
  onSize: (s: StickerSize) => void;
  verify: () => Promise<void>;
}) {
  const { t: tr } = useAppLocale(),
    [profile, setProfile] = useState<HardwareProfile | null>(null);
  return (
    <details>
      <summary>{tr('업체 장비 선택 · 직접 출력')}</summary>
      <HardwareSelector
        kind="printer"
        onChange={(p) => {
          setProfile(p);
          if (p) onSize(p.config.size);
        }}
      />
      {profile && (
        <PrinterSession
          key={profile.id + profile.revision}
          {...{ profile, data, images, size, verify }}
        />
      )}
    </details>
  );
}
