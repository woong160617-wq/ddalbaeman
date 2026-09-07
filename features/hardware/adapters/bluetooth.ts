import type { HardwareProfile } from '@/domain/hardware/types';
import {
  type HardwareConnection,
  type DeviceNavigator,
  aborted,
  timeout,
} from './types';
const uuid = (v: string) => (v.length === 4 ? parseInt(v, 16) : v);
export async function connectBluetooth(
  profile: HardwareProfile,
): Promise<HardwareConnection> {
  const bluetooth = (navigator as DeviceNavigator).bluetooth;
  if (!bluetooth)
    throw Error(
      '이 브라우저는 Bluetooth LE를 지원하지 않습니다. 제조사 앱 또는 수동 입력을 사용하세요.',
    );
  const c = profile.config,
    device = await bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [uuid(c.service)],
    });
  if (!device.gatt) throw Error('Bluetooth GATT 장비가 아닙니다.');
  try {
    const server = await device.gatt.connect(),
      service = await server.getPrimaryService(uuid(c.service)),
      characteristic = await service.getCharacteristic(uuid(c.characteristic));
    return {
      name: device.name || profile.name,
      close: async () => {
        device.gatt?.disconnect();
      },
      async read(accept, signal) {
        let buffer = '',
          finish: ((v: string) => void) | undefined,
          fail: ((e: Error) => void) | undefined;
        const decoder = new TextDecoder(),
          onData = () => {
            const v = characteristic.value;
            if (!v) return;
            buffer += decoder.decode(
              new Uint8Array(v.buffer, v.byteOffset, v.byteLength),
              { stream: true },
            );
            if (buffer.length > 4096) {
              fail?.(
                Error('저울 데이터가 너무 깁니다. 줄바꿈과 형식을 확인하세요.'),
              );
              return;
            }
            let end;
            while ((end = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, end).replace(/\r$/, '');
              buffer = buffer.slice(end + 1);
              if (accept(line)) finish?.(line);
            }
          },
          stop = () => fail?.(Error('저울 연결이 종료되었습니다.'));
        const result = new Promise<string>((resolve, reject) => {
          finish = resolve;
          fail = reject;
        });
        void result.catch(() => {}); // A disconnect may arrive before notification setup completes.
        characteristic.addEventListener('characteristicvaluechanged', onData);
        device.addEventListener('gattserverdisconnected', stop);
        signal.addEventListener('abort', stop);
        try {
          aborted(signal);
          await characteristic.startNotifications();
          return await timeout(result);
        } finally {
          characteristic.removeEventListener(
            'characteristicvaluechanged',
            onData,
          );
          device.removeEventListener('gattserverdisconnected', stop);
          signal.removeEventListener('abort', stop);
          await characteristic.stopNotifications().catch(() => {});
        }
      },
      async write(bytes, signal, progress) {
        const method =
          c.writeMode === 'response'
            ? characteristic.writeValueWithResponse
            : characteristic.writeValueWithoutResponse;
        if (!method)
          throw Error('설정한 Bluetooth 전송 방식을 지원하지 않습니다.');
        for (let i = 0; i < bytes.length; i += c.chunkSize) {
          aborted(signal);
          await timeout(
            method.call(characteristic, bytes.slice(i, i + c.chunkSize)),
          );
          progress(Math.min(i + c.chunkSize, bytes.length));
          if (c.delayMs) await new Promise((r) => setTimeout(r, c.delayMs));
        }
      },
    };
  } catch (e) {
    device.gatt.disconnect();
    throw e;
  }
}
