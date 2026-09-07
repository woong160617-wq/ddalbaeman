'use client';
import { useEffect, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback, Field } from '@/components/shared/controls';
import { message } from '@/lib/api';
export function CodeReader({
  label,
  onCode,
  disabled = false,
}: {
  label: string;
  onCode: (code: string) => void;
  disabled?: boolean;
}) {
  const { t: tr } = useAppLocale(),
    [code, setCode] = useState(''),
    [error, setError] = useState(''),
    [active, setActive] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    controller = useRef<IScannerControls | null>(null),
    generation = useRef(0);
  function stop() {
    generation.current++;
    controller.current?.stop();
    controller.current = null;
    if (video.current?.srcObject)
      (video.current.srcObject as MediaStream)
        .getTracks()
        .forEach((t) => t.stop());
    setActive(false);
  }
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.stop();
      if (video.current?.srcObject)
        (video.current.srcObject as MediaStream)
          .getTracks()
          .forEach((t) => t.stop());
    },
    [],
  );
  async function start() {
    setError('');
    setActive(true);
    const session = ++generation.current;
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (session !== generation.current || !video.current) return;
      const controls = await new BrowserQRCodeReader().decodeFromVideoDevice(
        undefined,
        video.current,
        (result) => {
          if (result && session === generation.current) {
            setCode(result.getText());
            stop();
          }
        },
      );
      if (session !== generation.current) controls.stop();
      else controller.current = controls;
    } catch (e) {
      if (session === generation.current) {
        stop();
        setError(message(e));
      }
    }
  }
  return (
    <div>
      <Field label={label}>
        <input
          value={code}
          maxLength={1000}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && code.trim() && !disabled) {
              e.preventDefault();
              onCode(code.trim());
            }
          }}
        />
      </Field>
      <div className="button-row">
        <button
          className="btn"
          type="button"
          disabled={disabled}
          onClick={() => (active ? stop() : void start())}
        >
          {tr(active ? '카메라 중지' : '카메라로 QR 읽기')}
        </button>
        <button
          className="btn primary"
          type="button"
          disabled={disabled || !code.trim()}
          onClick={() => onCode(code.trim())}
        >
          {tr('읽은 QR 적용')}
        </button>
      </div>
      <video
        ref={video}
        muted
        playsInline
        className={active ? 'w-full max-w-sm rounded-xl' : 'hidden'}
      />
      <Feedback error={error} />
    </div>
  );
}
