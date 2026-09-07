import type { HardwareProfile } from '@/domain/hardware/types';
import {
  type HardwareConnection,
  type DeviceNavigator,
  aborted,
  timeout,
} from './types';
export async function connectSerial(
  profile: HardwareProfile,
): Promise<HardwareConnection> {
  const serial = (navigator as DeviceNavigator).serial;
  if (!serial)
    throw Error(
      '이 브라우저는 직렬 연결을 지원하지 않습니다. 시스템 인쇄 또는 수동 입력을 사용하세요.',
    );
  const port = await serial.requestPort();
  await port.open({ baudRate: profile.config.baudRate, bufferSize: 4096 });
  let buffer = '',
    closed = false;
  const close = async () => {
    if (!closed) {
      await port.close();
      closed = true;
    }
  };
  return {
    name: profile.name,
    close,
    async read(accept, signal) {
      if (closed || !port.readable) throw Error('장비를 다시 연결하세요.');
      const reader = port.readable.getReader(),
        decoder = new TextDecoder();
      let success = false;
      try {
        return await timeout(
          (async () => {
            while (true) {
              aborted(signal);
              const lineEnd = buffer.indexOf('\n');
              if (lineEnd >= 0) {
                const line = buffer.slice(0, lineEnd).replace(/\r$/, '');
                buffer = buffer.slice(lineEnd + 1);
                if (accept(line)) {
                  success = true;
                  return line;
                }
                continue;
              }
              const r = await reader.read();
              if (r.done) throw Error('저울 연결이 종료되었습니다.');
              buffer += decoder.decode(r.value, { stream: true });
              if (buffer.length > 4096)
                throw Error(
                  '저울 데이터가 너무 깁니다. 줄바꿈과 형식을 확인하세요.',
                );
            }
          })(),
        );
      } finally {
        if (!success) await reader.cancel().catch(() => {});
        reader.releaseLock();
        if (!success) await close().catch(() => {});
      }
    },
    async write(bytes, signal, progress) {
      if (closed || !port.writable) throw Error('장비를 다시 연결하세요.');
      const writer = port.writable.getWriter();
      try {
        for (let i = 0; i < bytes.length; i += 1024) {
          aborted(signal);
          await timeout(writer.write(bytes.slice(i, i + 1024)));
          progress(Math.min(i + 1024, bytes.length));
        }
      } finally {
        writer.releaseLock();
      }
    },
  };
}
