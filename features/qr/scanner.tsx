'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ScanLine,
  Keyboard,
  ImageUp,
  Square,
  CheckCheck,
} from 'lucide-react';
import { Choice, Feedback, Field } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import type { Hub, Role } from '@/domain/types';
import type { IScannerControls } from '@zxing/browser';
import { deviceStore } from '@/features/offline/storage';
import { ApiError } from '@/lib/api';
export function Scanner({
  hubs,
  role,
  spaceOnly = false,
  initialStage = 'pickup',
  initialHub = '',
  initialCode = '',
  onScanned,
  onOpen,
  onDeliveryOpen,
  owner,
}: {
  hubs: Hub[];
  role?: Role;
  spaceOnly?: boolean;
  initialStage?: string;
  initialHub?: string;
  initialCode?: string;
  onScanned: () => Promise<void>;
  onOpen: (id: string) => void;
  onDeliveryOpen?: (id: string) => void;
  owner?: string;
}) {
  const { t: tr, locale } = useAppLocale();
  const [stage, setStage] = useState(initialStage),
    [hubId, setHubId] = useState(initialHub || hubs[0]?.id || ''),
    [code, setCode] = useState(initialCode),
    [active, setActive] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [history, setHistory] = useState<
      {
        id: string;
        message: string;
        at: string;
        stage: string;
      }[]
    >([]),
    [busy, setBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    controls = useRef<IScannerControls | null>(null),
    mounted = useRef(true),
    cameraSession = useRef(0),
    starting = useRef(false),
    working = useRef(false),
    lastCode = useRef('');
  const stop = useCallback(() => {
    cameraSession.current++;
    controls.current?.stop();
    controls.current = null;
    if (video.current?.srcObject)
      (video.current.srcObject as MediaStream)
        .getTracks()
        .forEach((t) => t.stop());
    setActive(false);
  }, []);
  useEffect(() => {
    mounted.current = true;
    const videoElement = video.current;
    return () => {
      mounted.current = false;
      controls.current?.stop();
      if (videoElement?.srcObject)
        (videoElement.srcObject as MediaStream)
          .getTracks()
          .forEach((t) => t.stop());
    };
  }, []);
  async function submit(value = code) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await post<{
        id: string;
        message: string;
        duplicate: boolean;
      }>(
        spaceOnly ? '/api/sharing' : '/api/scan',
        spaceOnly
          ? { action: 'receive', code: value }
          : { code: value, stage, hubId },
      );
      setSuccess(result.message);
      setHistory((prev) =>
        [
          { ...result, stage, at: new Date().toLocaleTimeString(locale) },
          ...prev,
        ].slice(0, 20),
      );
      setCode('');
      await onScanned();
    } catch (e) {
      if (
        !spaceOnly &&
        owner &&
        (!(e instanceof ApiError) || e.status >= 500)
      ) {
        try {
          const s = await deviceStore();
          await s.enqueue(owner, 'scan', { code: value, stage, hubId });
          setSuccess(
            '기기에 전송 대기했습니다. 연결 후 서버 확인을 거쳐 반영됩니다.',
          );
          setCode('');
        } catch (saveError) {
          setError(message(saveError));
        }
      } else setError(message(e));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function camera() {
    if (starting.current || active) return;
    starting.current = true;
    const session = ++cameraSession.current;
    setError('');
    lastCode.current = '';
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (!mounted.current || cameraSession.current !== session) return;
      const reader = new BrowserQRCodeReader();
      setActive(true);
      const ctl = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        video.current!,
        (result) => {
          if (result && mounted.current && cameraSession.current === session) {
            const value = result.getText();
            if (lastCode.current !== value && !working.current) {
              lastCode.current = value;
              void submit(value);
            }
          }
        },
      );
      if (!mounted.current || cameraSession.current !== session) {
        ctl.stop();
        return;
      }
      controls.current = ctl;
    } catch {
      stop();
      setError(
        '카메라를 열 수 없습니다. 브라우저 카메라 권한을 확인하거나 QR 사진·코드 입력을 이용하세요.',
      );
    } finally {
      starting.current = false;
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('QR 스캔 · 입고')}</p>
          <h1>
            {tr('QR 스캔 ·')}{' '}
            {stage === 'destination'
              ? tr('배송지 확인')
              : stage === 'receive'
                ? tr('입고 검수')
                : tr('박스 인수')}
          </h1>
          <p>
            {stage === 'destination'
              ? tr(
                  '모든 박스를 스캔한 뒤 작업 내역을 열어 수취인 서명으로 배송을 완료하세요.',
                )
              : tr(
                  '박스마다 스캔하세요. 모든 박스가 확인되면 오더 상태가 자동으로 바뀝니다.',
                )}
          </p>
        </div>
        <div className="scan-symbol">
          <ScanLine size={30} />
        </div>
      </div>
      <div className="scanner-grid">
        <section className="panel scanner-panel">
          {!spaceOnly && (
            <div className="form-grid">
              <Field label={tr('스캔 작업')}>
                <Choice
                  label={tr('스캔 작업')}
                  value={stage}
                  onChange={(v) => {
                    stop();
                    setStage(v);
                    lastCode.current = '';
                  }}
                  items={[
                    { value: 'pickup', label: tr('기사 · 박스 인수') },
                    { value: 'destination', label: tr('배송지 · 박스 확인') },
                    ...(role === 'admin'
                      ? [{ value: 'receive', label: tr('관리자 · 입고 검수') }]
                      : []),
                  ]}
                />
              </Field>
              {stage === 'receive' && (
                <Field label={tr('현재 입고지')}>
                  <Choice
                    label={tr('현재 입고지')}
                    value={hubId}
                    onChange={(v) => {
                      stop();
                      setHubId(v);
                    }}
                    items={hubs.map((h) => ({ value: h.id, label: h.name }))}
                  />
                </Field>
              )}
            </div>
          )}
          <Feedback error={tr(error)} success={tr(success)} />
          <div className={`camera-frame ${active ? 'active' : ''}`}>
            <video
              ref={video}
              playsInline
              muted
              className={active ? '' : 'hidden'}
              autoPlay
            />
            {!active && (
              <>
                <ScanLine size={74} />
                <strong>{tr('박스 QR을 카메라에 맞춰주세요.')}</strong>
                <p>{tr('인수·입고 내역이 자동으로 기록됩니다.')}</p>
              </>
            )}
            <div className="camera-corner top-left" />
            <div className="camera-corner bottom-right" />
          </div>
          <div className="button-row">
            <button
              className="btn primary grow"
              onClick={active ? stop : camera}
              disabled={busy}
            >
              {active ? <Square size={16} /> : <Camera size={17} />}{' '}
              {active ? tr('카메라 중지') : tr('카메라로 스캔')}
            </button>
            <label className="btn">
              <ImageUp size={17} />
              {tr('QR 사진')}
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  stop();
                  if (file.size > 10 * 1024 * 1024) {
                    setError('10MB 이하 사진을 선택하세요.');
                    return;
                  }
                  const url = URL.createObjectURL(file);
                  try {
                    const { BrowserQRCodeReader } =
                      await import('@zxing/browser');
                    const result =
                      await new BrowserQRCodeReader().decodeFromImageUrl(url);
                    setCode(result.getText());
                    setSuccess(
                      'QR을 읽었습니다. 아래 확인 버튼으로 처리하세요.',
                    );
                    setError('');
                  } catch {
                    setError(
                      'QR을 읽지 못했습니다. 선명한 QR 사진을 선택하세요.',
                    );
                  } finally {
                    URL.revokeObjectURL(url);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>
          <form
            className="manual-scan"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label htmlFor="qr-manual-code">
              <Keyboard size={17} />
              {tr('QR 코드 또는 QR 링크 직접 입력')}
            </label>
            <div className="flex gap-2">
              <input
                id="qr-manual-code"
                required
                aria-label={tr('QR 코드 입력')}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={tr('DBM:…:1 또는 QR 링크')}
              />
              <button className="btn" disabled={busy}>
                {tr('확인')}
              </button>
            </div>
          </form>
          <p className="help-text">
            {tr(
              '중복 스캔은 다시 집계하지 않습니다. 다른 입고지의 박스는 입고가 차단됩니다.',
            )}
          </p>
        </section>
        <aside className="panel">
          <div className="panel-heading">
            <h2>{tr('이번 작업 내역')}</h2>
            <CheckCheck size={21} className="muted" />
          </div>
          {history.length ? (
            history.map((item, i) => (
              <button
                disabled={spaceOnly}
                className="scan-history"
                aria-label={
                  spaceOnly
                    ? tr(item.message)
                    : tr('{0} · 배송 건 열기', { '0': item.message })
                }
                key={i}
                onClick={() => {
                  stop();
                  if (item.stage === 'destination' && onDeliveryOpen)
                    onDeliveryOpen(item.id);
                  else onOpen(item.id);
                }}
              >
                <span className="status-dot" />
                <div>
                  <strong>{item.message}</strong>
                  <small>
                    {item.at}
                    {tr('· 오더 열기')}
                  </small>
                </div>
              </button>
            ))
          ) : (
            <p className="empty-small">
              {tr('첫 박스를 스캔하면')}
              <br />
              {tr('처리 결과가 여기에 표시됩니다.')}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
