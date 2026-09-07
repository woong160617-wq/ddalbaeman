import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueue,
  list,
  update,
  remove,
  sync,
  activate,
  printTask,
} from '../public/queue-store.js';
const local = new Map();
globalThis.localStorage = {
  setItem: (k, v) => local.set(k, v),
  getItem: (k) => local.get(k) || null,
};
const response = (value, status = 200) => Response.json(value, { status });
test('offline queue persists unique scans and protects each account', async () => {
  const a = await enqueue('a', 'scan', { code: 'DBM:test:1', stage: 'pickup' });
  const b = await enqueue('a', 'scan', { code: 'DBM:test:1', stage: 'pickup' });
  assert.equal(a.id, b.id);
  assert.equal((await list('a')).length, 1);
  assert.equal((await list('b')).length, 0);
  await update('b', a.id, { status: 'done' });
  await remove('b', a.id);
  assert.equal((await list('a'))[0].status, 'pending');
  await remove('a', a.id);
  assert.equal((await list('a')).length, 0);
});
test('replay keeps uncertain work pending, validates server response, and accepts duplicate acknowledgment', async () => {
  const owner = 'replay';
  activate(owner);
  const task = await enqueue(owner, 'scan', {
    code: 'DBM:replay:1',
    stage: 'pickup',
  });
  let calls = 0;
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : (calls++, Promise.reject(new TypeError('offline')));
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'pending');
  assert.equal(calls, 1);
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : new Response('<html>Login</html>');
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'pending');
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : response({ error: 'server unavailable' }, 503);
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'pending');
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : response({ id: 'order', duplicate: true });
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'done');
  assert.equal((await list(owner))[0].attempts, 3);
  assert.equal((await enqueue(owner, 'scan', task.payload)).status, 'done');
});
test('replay refuses a changed login before posting any scan', async () => {
  const owner = 'account';
  activate(owner);
  await enqueue(owner, 'scan', { code: 'DBM:account:1', stage: 'pickup' });
  let posts = 0;
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: 'someone-else' })
      : (posts++, response({ id: 'unexpected' }));
  await assert.rejects(() => sync(owner), /계정/);
  assert.equal(posts, 0);
  assert.equal((await list(owner))[0].status, 'pending');
});
test('business errors require explicit correction and retry', async () => {
  const owner = 'failed';
  activate(owner);
  const task = await enqueue(owner, 'scan', {
    code: 'DBM:failed:1',
    stage: 'destination',
  });
  let scans = 0;
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : (scans++, response({ error: 'wrong hub' }, 409));
  await sync(owner);
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'failed');
  assert.equal(scans, 1);
  await update(owner, task.id, { status: 'pending' });
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : response({ id: 'order' });
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'done');
});
test('queue recovers interrupted sending and enforces capacity and image limits', async () => {
  const owner = 'capacity';
  activate(owner);
  const t = await enqueue(owner, 'scan', {
    code: 'DBM:capacity:1',
    stage: 'pickup',
  });
  await update(owner, t.id, { status: 'sending' });
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: owner })
      : response({ id: 'order' });
  await sync(owner);
  assert.equal((await list(owner))[0].status, 'done');
  for (let i = 0; i < 250; i++)
    await enqueue(owner, 'scan', {
      code: 'DBM:capacity:' + i,
      stage: 'receive',
    });
  await assert.rejects(() =>
    enqueue(owner, 'scan', { code: 'extra', stage: 'pickup' }),
  );
  assert.equal(
    (await list(owner)).filter((t) => t.status !== 'done').length,
    250,
  );
  await assert.rejects(() =>
    enqueue('images', 'print', {
      images: [{ blob: new Blob([new Uint8Array(50 * 1024 * 1024 + 1)]) }],
    }),
  );
  assert.equal((await list('images')).length, 0);
});
test('stale or cancelled issued labels cannot print online', async () => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: true },
    configurable: true,
  });
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: 'printer' })
      : response({ revision: 'new', status: 'pending' });
  await assert.rejects(
    () =>
      printTask({
        owner: 'printer',
        kind: 'print',
        payload: { orderId: 'order', revision: 'old' },
      }),
    /변경/,
  );
  globalThis.fetch = async (url) =>
    url === '/api/device-session'
      ? response({ id: 'printer' })
      : response({ revision: 'old', status: 'cancelled' });
  await assert.rejects(
    () =>
      printTask({
        owner: 'printer',
        kind: 'print',
        payload: { orderId: 'order', revision: 'old' },
      }),
    /변경/,
  );
});
