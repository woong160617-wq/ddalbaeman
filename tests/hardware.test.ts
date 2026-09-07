import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScale, hardwareConfig } from '../domain/hardware/validation';
import { rasterZpl } from '../domain/hardware/zpl';
import {
  defaultHardwareConfig,
  type HardwareProfile,
} from '../domain/hardware/types';
import { connectSerial } from '../features/hardware/adapters/serial';
import { connectBluetooth } from '../features/hardware/adapters/bluetooth';
const profile: HardwareProfile = {
  id: 'test',
  ownerId: 'operations',
  kind: 'scale',
  name: 'Device',
  manufacturer: '',
  model: '',
  adapter: 'serial_ascii',
  revision: 'rev',
  active: 1,
  updatedAt: '',
  config: { ...defaultHardwareConfig, compatible: true },
};
test('scale readings enforce units, stability flags, format and positive range', () => {
  assert.equal(parseScale('ST,GS,+001.234kg', profile.config).grams, 1234);
  assert.equal(parseScale('US,NT,120g', profile.config).stable, false);
  assert.equal(
    parseScale('120.5 g', { protocol: 'weight_unit', unit: 'kg' }).grams,
    121,
  );
  assert.equal(
    parseScale('1.25', { protocol: 'stable_csv', unit: 'kg' }, true).grams,
    1250,
  );
  for (const raw of ['OL', '-2kg', 'ST,GS,1lb', 'ST,GS,0kg', 'ST,GS,30001kg'])
    assert.throws(() => parseScale(raw, profile.config));
  assert.throws(() => hardwareConfig('scale', 'zpl_ble', profile.config));
  assert.throws(() =>
    hardwareConfig('printer', 'zpl_ble', {
      ...profile.config,
      service: '',
      characteristic: '',
    }),
  );
});
test('raster labels produce bounded ZPL bands with deterministic black bits', () => {
  const rgba = new Uint8ClampedArray(9 * 129 * 4).fill(255);
  rgba.set([0, 0, 0, 255], 0);
  rgba.set([0, 0, 0, 255], 8 * 4);
  rgba.set([0, 0, 0, 255], 128 * 9 * 4);
  const z = new TextDecoder().decode(rasterZpl(rgba, 9, 129));
  assert.match(z, /\^PW9\^LL129/);
  assert.match(z, /\^FO0,0\^GFA,256,256,2,8080/);
  assert.match(z, /\^FO0,128\^GFA,2,2,2,8000\^FS/);
  assert.equal(z.endsWith('^XZ\n'), true);
  const full = new TextDecoder().decode(
    rasterZpl(new Uint8ClampedArray(800 * 1200 * 4).fill(255), 800, 1200),
  );
  for (const match of full.matchAll(/\^GFA,(\d+),(\d+),(\d+),([0-9A-F]+)/g)) {
    assert.ok(Number(match[1]) < 99999);
    assert.equal(match[4].length, Number(match[1]) * 2);
  }
});
test('serial adapter handles split lines, stable selection, ordered writes and cancellation', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    writes: Uint8Array[] = [],
    options: unknown[] = [];
  let closed = 0;
  const port = {
    readable: new ReadableStream<Uint8Array>({
      start(c) {
        for (const s of ['US,GS,1kg\nST,G', 'S,+1.250kg\n'])
          c.enqueue(new TextEncoder().encode(s));
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(b) {
        writes.push(b);
      },
    }),
    async open(v: unknown) {
      options.push(v);
    },
    async close() {
      closed++;
    },
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { serial: { requestPort: async () => port } },
  });
  try {
    const c = await connectSerial(profile);
    assert.equal(
      await c.read(
        (line) => parseScale(line, profile.config).stable,
        new AbortController().signal,
      ),
      'ST,GS,+1.250kg',
    );
    await c.write(new Uint8Array(2200), new AbortController().signal, () => {});
    assert.deepEqual(
      writes.map((b) => b.length),
      [1024, 1024, 152],
    );
    const abort = new AbortController();
    abort.abort();
    await assert.rejects(() =>
      c.write(new Uint8Array(1), abort.signal, () => {}),
    );
    assert.equal(writes.length, 3);
    await c.close();
    assert.equal(closed, 1);
    assert.deepEqual(options, [{ baudRate: 9600, bufferSize: 4096 }]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
  }
});
test('BLE adapter reads notifications and honors configured write chunks', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    writes: number[] = [];
  let disconnected = 0,
    stopped = 0;
  const characteristic = Object.assign(new EventTarget(), {
    value: new DataView(new ArrayBuffer(0)),
    async startNotifications() {
      queueMicrotask(() => {
        const b = new TextEncoder().encode('ST,GS,2kg\n');
        characteristic.value = new DataView(b.buffer);
        characteristic.dispatchEvent(new Event('characteristicvaluechanged'));
      });
      return characteristic;
    },
    async stopNotifications() {
      stopped++;
      return characteristic;
    },
    async writeValueWithResponse(b: Uint8Array) {
      writes.push(b.length);
    },
  });
  const device = Object.assign(new EventTarget(), {
    name: 'Scale',
    gatt: {
      connected: true,
      async connect() {
        return {
          getPrimaryService: async () => ({
            getCharacteristic: async () => characteristic,
          }),
        };
      },
      disconnect() {
        disconnected++;
      },
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { bluetooth: { requestDevice: async () => device } },
  });
  try {
    const c = await connectBluetooth({
      ...profile,
      adapter: 'ble_ascii',
      config: {
        ...profile.config,
        service: 'ffe0',
        characteristic: 'ffe1',
        delayMs: 0,
      },
    });
    assert.equal(
      await c.read(() => true, new AbortController().signal),
      'ST,GS,2kg',
    );
    assert.equal(stopped, 1);
    await c.write(new Uint8Array(45), new AbortController().signal, () => {});
    assert.deepEqual(writes, [20, 20, 5]);
    await c.close();
    assert.equal(disconnected, 1);
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
  }
});
