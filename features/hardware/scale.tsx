'use client';
import { useEffect, useRef, useState } from 'react';
import type { HardwareProfile, HardwareReading } from '@/domain/hardware/types';
import { parseScale } from '@/domain/hardware/validation';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback, Field } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { HardwareSelector } from './selector';
import { connectHardware } from './adapters';
import type { HardwareConnection } from './adapters/types';
function ScaleReader({
  profile,
  orderId,
  onUse,
}: {
  profile: HardwareProfile;
  orderId?: string;
  onUse?: (kg: number) => void;
}) {
  const { t: tr } = useAppLocale(),
    [raw, setRaw] = useState(''),
    [reading, setReading] = useState<HardwareReading | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [connected, setConnected] = useState(false),
    connection = useRef<HardwareConnection | null>(null),
    controller = useRef<AbortController | null>(null),
    generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
      void connection.current?.close().catch(() => {});
    },
    [],
  );
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  async function connect() {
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
  }
  return (
    <div>
      <p>
        {profile.name} · {profile.model || tr('실물 미구축 · 모델 미등록')}
      </p>
      <p className="help-text">
        {tr(
          '표시 중량·단위·안정 상태를 직접 확인하세요. 계근 기록은 장비 교정 인증이 아닙니다.',
        )}
      </p>
      <Feedback error={tr(error)} success={tr(success)} />
      {profile.adapter === 'manual' ? (
        <Field label={tr('표시 중량') + ' (' + profile.config.unit + ')'}>
          <input
            inputMode="decimal"
            value={raw}
            maxLength={30}
            disabled={busy}
            onChange={(e) => {
              setRaw(e.target.value);
              setReading(null);
              setConfirmed(false);
              setRequestId(crypto.randomUUID());
            }}
          />
        </Field>
      ) : (
        <div className="button-row">
          <button
            className="btn"
            type="button"
            disabled={busy || connected}
            onClick={() => void connect()}
          >
            {tr('저울 연결')}
          </button>
          <button
            className="btn"
            type="button"
            disabled={busy || !connected}
            onClick={async () => {
              setBusy(true);
              setError('');
              setReading(null);
              setConfirmed(false);
              controller.current = new AbortController();
              const current = generation.current;
              try {
                const line = await connection.current!.read((line) => {
                  try {
                    return parseScale(line, profile.config).stable;
                  } catch {
                    return false;
                  }
                }, controller.current.signal);
                if (current !== generation.current) return;
                setReading(parseScale(line, profile.config));
                setRaw(line);
                setRequestId(crypto.randomUUID());
              } catch (e) {
                setError(message(e));
                await connection.current?.close().catch(() => {});
                connection.current = null;
                setConnected(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr('안정 중량 읽기')}
          </button>
          <button
            className="btn"
            type="button"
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
      {reading && (
        <output>
          {reading.grams / 1000} kg · {reading.raw}
        </output>
      )}
      <label>
        <input
          type="checkbox"
          checked={confirmed}
          disabled={busy}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        {tr('저울 표시값과 안정 상태를 확인했습니다.')}
      </label>
      <button
        className="btn"
        type="button"
        disabled={
          busy || !confirmed || (!reading && profile.adapter !== 'manual')
        }
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            const r = await post<HardwareReading>('/api/hardware/records', {
              requestId,
              profileId: profile.id,
              profileRevision: profile.revision,
              raw,
              orderId,
              confirmed,
            });
            setReading(r);
            onUse?.(r.grams / 1000);
            setSuccess(
              onUse
                ? '계근 기록을 저장하고 중량 입력에 적용했습니다.'
                : '계근 기록을 저장했습니다.',
            );
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {tr(onUse ? '확인 중량 기록 · 적용' : '확인 중량 기록')}
      </button>
    </div>
  );
}
export function ScaleCapture({
  orderId,
  onUse,
  profile: fixed,
}: {
  orderId?: string;
  onUse?: (kg: number) => void;
  profile?: HardwareProfile;
}) {
  const { t: tr } = useAppLocale(),
    [profile, setProfile] = useState<HardwareProfile | null>(null),
    selected = fixed || profile;
  return (
    <details>
      <summary>{tr('전자저울 · 계근값 적용')}</summary>
      {!fixed && <HardwareSelector kind="scale" onChange={setProfile} />}{' '}
      {selected && (
        <ScaleReader
          key={selected.id + selected.revision}
          profile={selected}
          orderId={orderId}
          onUse={onUse}
        />
      )}
    </details>
  );
}
