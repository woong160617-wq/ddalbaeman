import { ensure, number, text } from '../validation';
import {
  hardwareAdapters,
  type HardwareConfig,
  type HardwareAdapter,
  type HardwareReading,
} from './types';
export function hardwareConfig(
  kind: unknown,
  adapter: unknown,
  value: unknown,
): HardwareConfig {
  ensure(kind === 'printer' || kind === 'scale', '장비 종류를 확인하세요.');
  ensure(
    typeof adapter === 'string' && Object.hasOwn(hardwareAdapters, adapter),
    '연결 방식을 확인하세요.',
  );
  ensure(
    (kind === 'printer'
      ? ['browser', 'vendor_app', 'zpl_serial', 'zpl_ble']
      : ['manual', 'serial_ascii', 'ble_ascii']
    ).includes(adapter),
    '장비와 연결 방식이 일치하지 않습니다.',
  );
  ensure(
    value && typeof value === 'object' && !Array.isArray(value),
    '장비 설정을 확인하세요.',
  );
  const v = value as Record<string, unknown>;
  const service = text(v.service || '', '서비스 UUID', 36, false).toLowerCase(),
    characteristic = text(
      v.characteristic || '',
      '특성 UUID',
      36,
      false,
    ).toLowerCase();
  const validUuid = (s: string) =>
    /^[a-f0-9]{4}$|^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
      s,
    );
  ensure(
    (!service || validUuid(service)) &&
      (!characteristic || validUuid(characteristic)),
    'Bluetooth UUID 형식을 확인하세요.',
  );
  const compatible = v.compatible === true;
  if (compatible && adapter.includes('ble'))
    ensure(
      service && characteristic,
      '제조사가 지정한 Bluetooth 서비스와 특성 UUID를 입력하세요.',
    );
  ensure(
    v.size === 'compact' || v.size === 'standard',
    '지원 스티커 규격을 선택하세요.',
  );
  ensure(
    ['weight_unit', 'stable_csv'].includes(String(v.protocol)) &&
      ['kg', 'g'].includes(String(v.unit)),
    '저울 데이터 형식과 단위를 확인하세요.',
  );
  ensure(
    v.writeMode === 'response' || v.writeMode === 'without_response',
    'Bluetooth 전송 방식을 확인하세요.',
  );
  const baudRate = number(v.baudRate, '통신 속도', 1200, 115200, true);
  ensure(
    [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200].includes(baudRate),
    '표준 통신 속도를 선택하세요.',
  );
  return {
    size: v.size,
    baudRate,
    service,
    characteristic,
    chunkSize: number(v.chunkSize, '전송 묶음', 20, 512, true),
    delayMs: number(v.delayMs, '전송 간격 ms', 0, 200, true),
    writeMode: v.writeMode,
    protocol: v.protocol as HardwareConfig['protocol'],
    unit: v.unit as HardwareConfig['unit'],
    compatible,
  };
}
export function parseScale(
  rawValue: unknown,
  config: Pick<HardwareConfig, 'protocol' | 'unit'>,
  manual = false,
): HardwareReading {
  const raw = text(rawValue, '저울 원문', 120),
    match = manual
      ? /^(\d{1,8}(?:\.\d{1,6})?)$/.exec(raw)
      : config.protocol === 'stable_csv'
        ? /^(ST|US),\s*(GS|NT),\s*\+?(\d{1,8}(?:\.\d{1,6})?)\s*(kg|g)$/i.exec(
            raw,
          )
        : /^\+?(\d{1,8}(?:\.\d{1,6})?)\s*(kg|g)$/i.exec(raw);
  ensure(match, '지원 저울 형식이 아닙니다. 단위·안정 상태·원문을 확인하세요.');
  const value = Number(
      match[manual || config.protocol === 'weight_unit' ? 1 : 3],
    ),
    unit = (
      manual
        ? config.unit
        : match[config.protocol === 'weight_unit' ? 2 : 4].toLowerCase()
    ) as 'kg' | 'g',
    grams = Math.round(value * (unit === 'kg' ? 1000 : 1));
  ensure(grams > 0 && grams <= 30000000, '중량은 0 초과·30,000kg 이하입니다.');
  return {
    raw,
    grams,
    unit,
    stable:
      manual ||
      config.protocol === 'weight_unit' ||
      match[1].toUpperCase() === 'ST',
  };
}
export function directAdapter(adapter: HardwareAdapter) {
  return !['browser', 'vendor_app', 'manual'].includes(adapter);
}
