'use client';
import { useState } from 'react';
import {
  hardwareAdapters,
  defaultHardwareConfig,
  type HardwareProfile,
  type HardwareAdapter,
} from '@/domain/hardware/types';
import { directAdapter } from '@/domain/hardware/validation';
import { Field, Feedback, Choice } from '@/components/shared/controls';
import { useAppLocale } from '@/features/i18n/provider';
import { post, message } from '@/lib/api';
export function HardwareProfileForm({
  initial,
  ownerId,
  onDone,
}: {
  initial: HardwareProfile | null;
  ownerId: string;
  onDone: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [p, setP] = useState<HardwareProfile>(
      () =>
        initial || {
          id: crypto.randomUUID(),
          ownerId,
          kind: 'printer',
          name: '',
          manufacturer: '',
          model: '',
          adapter: 'browser',
          config: { ...defaultHardwareConfig },
          revision: '',
          active: 1,
          updatedAt: '',
        },
    ),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const cfg = (change: Partial<HardwareProfile['config']>) =>
    setP({ ...p, config: { ...p.config, ...change } });
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post('/api/hardware', {
            ...p,
            ownerId,
            active: !!p.active,
            requestId: crypto.randomUUID(),
            reason,
          });
          onDone();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <legend>{tr('장비 프로필 설정')}</legend>
        <p>
          {tr(
            '실제 모델이 정해지기 전에는 시스템 인쇄·제조사 앱·수동 입력을 선택하세요.',
          )}
        </p>
        <div className="cost-grid">
          <Choice
            label={tr('장비 종류')}
            value={p.kind}
            items={[
              { value: 'printer', label: '스티커 프린터' },
              { value: 'scale', label: '전자저울' },
            ]}
            onChange={(v) =>
              setP({
                ...p,
                kind: v as HardwareProfile['kind'],
                adapter: v === 'printer' ? 'browser' : 'manual',
                config: { ...defaultHardwareConfig },
              })
            }
          />
          {(['name', 'manufacturer', 'model'] as const).map((key, i) => (
            <Field key={key} label={tr(['장비 이름', '제조사', '모델'][i])}>
              <input
                required={key === 'name'}
                value={p[key]}
                maxLength={100}
                onChange={(e) => setP({ ...p, [key]: e.target.value })}
              />
            </Field>
          ))}
          <Choice
            label={tr('연결 방식')}
            value={p.adapter}
            items={Object.entries(hardwareAdapters)
              .filter(([key]) =>
                (p.kind === 'printer'
                  ? ['browser', 'vendor_app', 'zpl_serial', 'zpl_ble']
                  : ['manual', 'serial_ascii', 'ble_ascii']
                ).includes(key),
              )
              .map(([value, label]) => ({ value, label }))}
            onChange={(v) =>
              setP({
                ...p,
                adapter: v as HardwareAdapter,
                config: { ...p.config, compatible: false },
              })
            }
          />
          {p.kind === 'printer' ? (
            <Choice
              label={tr('스티커 규격')}
              value={p.config.size}
              onChange={(v) =>
                cfg({ size: v as HardwareProfile['config']['size'] })
              }
              items={[
                { value: 'compact', label: '80 × 130mm' },
                { value: 'standard', label: '100 × 150mm' },
              ]}
            />
          ) : (
            <>
              <Choice
                label={tr('저울 형식')}
                value={p.config.protocol}
                onChange={(v) =>
                  cfg({ protocol: v as HardwareProfile['config']['protocol'] })
                }
                items={[
                  { value: 'stable_csv', label: 'ST/US,GS/NT,+1.250kg' },
                  {
                    value: 'weight_unit',
                    label: '1.250 kg (안정 상태 수동 확인)',
                  },
                ]}
              />
              <Choice
                label={tr('수동 입력 단위')}
                value={p.config.unit}
                onChange={(v) => cfg({ unit: v as 'kg' | 'g' })}
                items={['kg', 'g'].map((v) => ({ value: v, label: v }))}
              />
            </>
          )}
          {p.adapter.includes('serial') && (
            <Choice
              label={tr('통신 속도 · 8N1')}
              value={String(p.config.baudRate)}
              items={[1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200].map(
                (v) => ({ value: String(v), label: String(v) }),
              )}
              onChange={(v) => cfg({ baudRate: Number(v) })}
            />
          )}
          {p.adapter.includes('ble') && (
            <>
              {(['service', 'characteristic'] as const).map((key, i) => (
                <Field key={key} label={tr(i ? '특성 UUID' : '서비스 UUID')}>
                  <input
                    maxLength={36}
                    value={p.config[key]}
                    onChange={(e) => cfg({ [key]: e.target.value })}
                  />
                </Field>
              ))}
              {p.kind === 'printer' && (
                <>
                  <Field label={tr('전송 묶음 bytes')}>
                    <input
                      type="number"
                      min={20}
                      max={512}
                      value={p.config.chunkSize}
                      onChange={(e) =>
                        cfg({ chunkSize: Number(e.target.value) })
                      }
                    />
                  </Field>
                  <Field label={tr('전송 간격 ms')}>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={p.config.delayMs}
                      onChange={(e) => cfg({ delayMs: Number(e.target.value) })}
                    />
                  </Field>
                  <Choice
                    label={tr('Bluetooth 응답 방식')}
                    value={p.config.writeMode}
                    onChange={(v) =>
                      cfg({
                        writeMode: v as HardwareProfile['config']['writeMode'],
                      })
                    }
                    items={[
                      { value: 'response', label: '응답 있는 쓰기' },
                      { value: 'without_response', label: '응답 없는 쓰기' },
                    ]}
                  />
                </>
              )}
            </>
          )}
        </div>
        {directAdapter(p.adapter) && (
          <>
            <p className="packing-note">
              {tr(
                p.kind === 'printer'
                  ? '직접 출력은 ZPL·203dpi 호환 장비용입니다. 연결·출력 시험은 장비 설치 후 수행하세요.'
                  : '저울은 줄바꿈(LF)이 있는 ASCII 텍스트를 사용합니다. 바이너리·독자 규격은 별도 어댑터가 필요합니다.',
              )}
            </p>
            <label>
              <input
                type="checkbox"
                checked={p.config.compatible}
                onChange={(e) => cfg({ compatible: e.target.checked })}
              />
              {tr('제조사 설명서의 프로토콜·규격을 확인했습니다.')}
            </label>
          </>
        )}
        <label>
          <input
            type="checkbox"
            checked={!!p.active}
            onChange={(e) => setP({ ...p, active: e.target.checked ? 1 : 0 })}
          />
          {tr('사용')}
        </label>
        <Field label={tr('변경 사유')}>
          <input
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <Feedback error={tr(error)} />
        <div className="button-row">
          <button className="btn primary">{tr('장비 설정 저장')}</button>
          <button className="btn" type="button" onClick={onDone}>
            {tr('닫기')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
