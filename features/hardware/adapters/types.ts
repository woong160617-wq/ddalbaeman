export interface HardwareConnection {
  name: string;
  read: (
    accept: (line: string) => boolean,
    signal: AbortSignal,
  ) => Promise<string>;
  write: (
    bytes: Uint8Array,
    signal: AbortSignal,
    progress: (sent: number) => void,
  ) => Promise<void>;
  close: () => Promise<void>;
}
export interface SerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open: (options: { baudRate: number; bufferSize: number }) => Promise<void>;
  close: () => Promise<void>;
}
export interface SerialApi {
  requestPort: () => Promise<SerialPort>;
}
export interface GattCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications: () => Promise<GattCharacteristic>;
  stopNotifications: () => Promise<GattCharacteristic>;
  writeValueWithResponse?: (bytes: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (bytes: BufferSource) => Promise<void>;
}
export interface BleDevice extends EventTarget {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: string | number) => Promise<{
        getCharacteristic: (
          uuid: string | number,
        ) => Promise<GattCharacteristic>;
      }>;
    }>;
    disconnect: () => void;
  };
}
export interface BluetoothApi {
  requestDevice: (options: {
    acceptAllDevices: boolean;
    optionalServices: (string | number)[];
  }) => Promise<BleDevice>;
}
export type DeviceNavigator = Navigator & {
  serial?: SerialApi;
  bluetooth?: BluetoothApi;
};
export function aborted(signal: AbortSignal) {
  if (signal.aborted)
    throw Error('장비 작업을 중지했습니다. 실제 출력 여부를 확인하세요.');
}
export async function timeout<T>(promise: Promise<T>, ms = 10000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              Error(
                '장비 응답 시간이 초과되었습니다. 연결과 실제 출력물을 확인하세요.',
              ),
            ),
          ms,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}
