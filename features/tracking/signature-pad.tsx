'use client';
import { useAppLocale } from '@/features/i18n/provider';
/* eslint-disable jsx-a11y/prefer-tag-over-role -- Interactive SVG strokes require an SVG surface, not an img element. */
import { useRef } from 'react';
import type { PointerEvent } from 'react';
import type { SignatureStrokes } from '@/domain/signature';
export function SignaturePad({
  value,
  onChange,
  disabled = false,
}: {
  value: SignatureStrokes;
  onChange: (v: SignatureStrokes) => void;
  disabled?: boolean;
}) {
  const { t: tr } =
    /* eslint-disable jsx-a11y/prefer-tag-over-role -- Interactive SVG strokes require an SVG surface, not an img element. */
    useAppLocale();
  const pointer = useRef<number | null>(null),
    current = useRef<SignatureStrokes>(value);
  function point(e: PointerEvent<SVGSVGElement>): [number, number] {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(
        Math.max(0, Math.min(600, ((e.clientX - r.left) * 600) / r.width)) * 10,
      ) / 10,
      Math.round(
        Math.max(0, Math.min(220, ((e.clientY - r.top) * 220) / r.height)) * 10,
      ) / 10,
    ];
  }
  function stop(e: PointerEvent<SVGSVGElement>) {
    if (pointer.current === e.pointerId) pointer.current = null;
  }
  return (
    <div className="signature-input">
      <p>{tr('수취인이 아래 칸에 직접 서명해 주세요.')}</p>
      <svg
        viewBox="0 0 600 220"
        role="img"
        aria-label={tr('수취인 서명 입력란')}
        className="signature-pad"
        onPointerDown={(e) => {
          if (disabled || pointer.current !== null || value.length >= 40)
            return;
          e.preventDefault();
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          current.current = [...value, [point(e)]];
          onChange(current.current);
        }}
        onPointerMove={(e) => {
          if (disabled || pointer.current !== e.pointerId) return;
          if (current.current.reduce((n, s) => n + s.length, 0) >= 2500) return;
          const strokes = current.current.slice();
          strokes[strokes.length - 1] = [
            ...strokes[strokes.length - 1],
            point(e),
          ];
          current.current = strokes;
          onChange(strokes);
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        {value.map((stroke, i) => (
          <polyline
            key={i}
            points={stroke.map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke="#17293c"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <button
        type="button"
        className="btn small"
        disabled={disabled}
        onClick={() => {
          pointer.current = null;
          current.current = [];
          onChange([]);
        }}
      >
        {tr('서명 지우기')}
      </button>
    </div>
  );
}
