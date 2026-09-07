import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createReadPoller,
  type PollRuntime,
  type ReadState,
} from '../lib/read-poller';
import { api, ApiError } from '../lib/api';

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
function fixture(
  interval = 15000,
  failImmediately = false,
  clearOnLoad = false,
) {
  let now = 1000,
    visible = true,
    online = true,
    counter = 0;
  type Timer = ReturnType<typeof setTimeout>;
  const timers = new Map<Timer, { at: number; fn: () => void }>();
  const runtime: PollRuntime = {
    now: () => now,
    visible: () => visible,
    online: () => online,
    setTimer: (fn, ms) => {
      const id = ++counter as unknown as Timer;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
  };
  const requests: {
    signal: AbortSignal;
    resolve(value: number): void;
    reject(error: Error): void;
  }[] = [];
  const states: ReadState<number>[] = [];
  const poller = createReadPoller<number>({
    runtime,
    interval,
    clearOnLoad,
    load: (signal) =>
      new Promise<number>((resolve, reject) => {
        requests.push({ signal, resolve, reject });
        if (failImmediately) reject(new ApiError('unavailable', 503));
      }),
    emit: (state) => states.push(state),
  });
  async function advance(ms: number) {
    const target = now + ms;
    for (;;) {
      const first = [...timers]
        .filter(([, t]) => t.at <= target)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!first) break;
      now = first[1].at;
      timers.delete(first[0]);
      first[1].fn();
      await flush();
    }
    now = target;
    await flush();
  }
  return {
    poller,
    requests,
    states,
    timers,
    advance,
    visible: (v: boolean) => {
      visible = v;
    },
    online: (v: boolean) => {
      online = v;
    },
  };
}

void test('slow reads and focus bursts never overlap; next interval starts after completion', async () => {
  const f = fixture();
  void f.poller.start();
  await f.advance(20000);
  for (let i = 0; i < 100; i++) void f.poller.wake();
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].signal.aborted, false);
  f.requests[0].resolve(7);
  await flush();
  await f.advance(14999);
  assert.equal(f.requests.length, 1);
  await f.advance(1);
  assert.equal(f.requests.length, 2);
  f.poller.stop();
  await flush();
});

void test('manual refresh during an old GET awaits exactly one fresh read after mutation', async () => {
  const f = fixture();
  void f.poller.start();
  let returned = false;
  const refreshes = Promise.all([f.poller.refresh(), f.poller.refresh()]).then(
    () => {
      returned = true;
    },
  );
  f.requests[0].resolve(1);
  await flush();
  assert.equal(f.requests.length, 2);
  assert.equal(returned, false);
  assert.equal(
    f.states.some((s) => s.data === 1),
    false,
  );
  f.requests[1].resolve(2);
  await refreshes;
  assert.equal(f.states.at(-1)?.data, 2);
  assert.equal(f.states.at(-1)?.loading, false);
  f.poller.stop();
});

void test('hidden tabs stop reads and overdue visibility resumes once', async () => {
  const f = fixture();
  void f.poller.start();
  f.requests[0].resolve(1);
  await flush();
  f.visible(false);
  await f.poller.wake();
  await f.advance(300000);
  assert.equal(f.requests.length, 1);
  assert.equal(f.timers.size, 0);
  f.visible(true);
  void f.poller.wake();
  void f.poller.wake();
  assert.equal(f.requests.length, 2);
  f.poller.stop();
  await flush();
});

void test('offline hints pause automatic reads but never block a manual recovery', async () => {
  const f = fixture();
  f.online(false);
  void f.poller.start();
  f.requests[0].resolve(1);
  await flush();
  await f.advance(150000);
  assert.equal(f.requests.length, 1);
  const manual = f.poller.refresh();
  assert.equal(f.requests.length, 2);
  f.requests[1].resolve(2);
  await manual;
  await f.advance(1000);
  f.online(true);
  void f.poller.reconnect();
  void f.poller.reconnect();
  assert.equal(f.requests.length, 3);
  f.poller.stop();
  await flush();
});

void test('failures retain known results, back off to two minutes and reset after success', async () => {
  const f = fixture();
  void f.poller.start();
  f.requests[0].resolve(8);
  await flush();
  await f.advance(15000);
  f.requests[1].reject(new ApiError('unavailable', 503));
  await flush();
  assert.equal(f.states.at(-1)?.data, 8);
  for (const [index, wait] of [
    [2, 30000],
    [3, 60000],
    [4, 120000],
    [5, 120000],
  ]) {
    void f.poller.wake();
    void f.poller.reconnect();
    await f.advance(wait - 1);
    assert.equal(f.requests.length, index);
    await f.advance(1);
    assert.equal(f.requests.length, index + 1);
    f.requests[index].reject(new Error('connection'));
    await flush();
  }
  const manual = f.poller.refresh();
  f.requests[6].resolve(9);
  await manual;
  await f.advance(15000);
  assert.equal(f.requests.length, 8);
  assert.equal(f.states.at(-1)?.error, null);
  f.poller.stop();
  await flush();
});

void test('expired authorization clears private data and stops retries until explicit refresh', async () => {
  for (const status of [401, 403]) {
    const f = fixture();
    void f.poller.start();
    f.requests[0].resolve(99);
    await flush();
    await f.advance(15000);
    f.requests[1].reject(new ApiError('denied', status));
    await flush();
    assert.equal(f.states.at(-1)?.data, null);
    assert.equal(f.states.at(-1)?.updatedAt, null);
    await f.advance(3600000);
    await f.poller.wake();
    await f.poller.reconnect();
    assert.equal(f.requests.length, 2);
    const manual = f.poller.refresh();
    f.requests[2].resolve(10);
    await manual;
    assert.equal(f.states.at(-1)?.data, 10);
    f.poller.stop();
  }
});

void test('hung reads time out, ignore late data and recover on a new request', async () => {
  const f = fixture();
  void f.poller.start();
  await f.advance(30000);
  assert.equal(f.requests[0].signal.aborted, true);
  const error = f.states.at(-1)?.error;
  assert.ok(error instanceof ApiError);
  assert.equal(error.status, 408);
  f.requests[0].resolve(123);
  await flush();
  assert.equal(f.states.at(-1)?.data, null);
  await f.advance(30000);
  assert.equal(f.requests.length, 2);
  f.requests[1].resolve(2);
  await flush();
  assert.equal(f.states.at(-1)?.data, 2);
  f.poller.stop();
});

void test('disposed/filter-changed controllers abort and cannot emit stale results or timers', async () => {
  const f = fixture();
  const running = f.poller.start();
  const count = f.states.length;
  f.poller.stop();
  await running;
  assert.equal(f.requests[0].signal.aborted, true);
  assert.equal(f.timers.size, 0);
  f.requests[0].resolve(50);
  await flush();
  await f.poller.refresh();
  await f.poller.wake();
  assert.equal(f.states.length, count);
  assert.equal(f.requests.length, 1);
});

void test('one-shot resources do not poll or refresh on window focus', async () => {
  const f = fixture(0);
  void f.poller.start();
  f.requests[0].resolve(1);
  await flush();
  await f.advance(3600000);
  await f.poller.wake();
  await f.poller.reconnect();
  assert.equal(f.requests.length, 1);
  assert.equal(f.timers.size, 0);
  f.poller.stop();
});

void test('API preserves authentication status for HTML login responses and rejects malformed success', async () => {
  const original = globalThis.fetch;
  try {
    for (const [status, expected] of [
      [401, 401],
      [403, 403],
      [200, 502],
      [503, 503],
    ]) {
      globalThis.fetch = async () =>
        new Response('<html>login</html>', {
          status,
          headers: { 'Content-Type': 'text/html' },
        });
      await assert.rejects(
        api('/api/workspace'),
        (e: unknown) => e instanceof ApiError && e.status === expected,
      );
    }
    globalThis.fetch = async () => new Response('null', { status: 500 });
    await assert.rejects(
      api('/api/workspace'),
      (e: unknown) => e instanceof ApiError && e.status === 500,
    );
  } finally {
    globalThis.fetch = original;
  }
});

void test('100 simulated workspaces limit a ten-minute outage to 700 reads instead of 4100', async () => {
  const clients = Array.from({ length: 100 }, () => fixture(15000, true));
  await Promise.all(clients.map((f) => f.poller.start()));
  await Promise.all(clients.map((f) => f.advance(600000)));
  assert.equal(
    clients.reduce((n, f) => n + f.requests.length, 0),
    700,
  );
  for (const f of clients) {
    assert.equal(f.requests.length, 7);
    f.poller.stop();
  }
});

void test('API retains Headers and tuple headers without overriding explicit content type', async () => {
  const original = globalThis.fetch;
  const received: Headers[] = [];
  try {
    globalThis.fetch = async (_url, options) => {
      received.push(new Headers(options?.headers));
      return Response.json({ ok: true });
    };
    await api('/api/test', { headers: new Headers({ 'X-Request-ID': 'one' }) });
    await api('/api/test', {
      headers: [
        ['Content-Type', 'text/plain'],
        ['X-Request-ID', 'two'],
      ],
    });
    await api('/api/test', { method: 'POST', body: new FormData() });
    assert.equal(received[0].get('X-Request-ID'), 'one');
    assert.equal(received[0].get('Content-Type'), 'application/json');
    assert.equal(received[1].get('X-Request-ID'), 'two');
    assert.equal(received[1].get('Content-Type'), 'text/plain');
    assert.equal(received[2].has('Content-Type'), false);
  } finally {
    globalThis.fetch = original;
  }
});

void test('server cooldown retains last data and cannot be bypassed by manual refresh, focus or reconnect', async () => {
  const f = fixture();
  void f.poller.start();
  f.requests[0].resolve(88);
  await flush();
  await f.advance(15000);
  f.requests[1].reject(new ApiError('busy', 429, 316000));
  await flush();
  assert.equal(f.states.at(-1)?.data, 88);
  assert.equal(f.states.at(-1)?.updatedAt, 1000);
  const error = f.states.at(-1)?.error;
  assert.ok(error instanceof ApiError);
  assert.equal(error.retryAt, 316000);
  assert.ok(error.message.includes('1970-01-01T00:05:16.000Z'));
  for (let i = 0; i < 100; i++) {
    await f.poller.refresh();
    await f.poller.wake();
    await f.poller.reconnect();
  }
  await f.advance(299999);
  assert.equal(f.requests.length, 2);
  await f.advance(1);
  assert.equal(f.requests.length, 3);
  f.requests[2].resolve(89);
  await flush();
  assert.equal(f.states.at(-1)?.error, null);
  await f.advance(15000);
  assert.equal(f.requests.length, 4);
  f.poller.stop();
});

void test('a refresh queued before a throttled response waits instead of immediately retrying', async () => {
  const f = fixture();
  void f.poller.start();
  const refresh = f.poller.refresh();
  f.requests[0].reject(new ApiError('maintenance', 503, 301000));
  await refresh;
  assert.equal(f.requests.length, 1);
  assert.equal(f.states.at(-1)?.loading, false);
  assert.ok(f.states.at(-1)?.error instanceof ApiError);
  await f.advance(299999);
  assert.equal(f.requests.length, 1);
  await f.advance(1);
  assert.equal(f.requests.length, 2);
  f.poller.stop();
});

void test('offline and hidden transitions retain the server deadline and resume polling afterwards', async () => {
  const f = fixture();
  void f.poller.start();
  f.requests[0].reject(new ApiError('busy', 429, 301000));
  await flush();
  f.online(false);
  await f.poller.wake();
  await f.advance(60000);
  f.online(true);
  await f.poller.reconnect();
  assert.equal(f.requests.length, 1);
  assert.equal([...f.timers.values()][0].at, 301000);
  f.visible(false);
  await f.poller.wake();
  assert.equal(f.timers.size, 0);
  await f.advance(60000);
  f.visible(true);
  await f.poller.wake();
  await f.advance(179999);
  assert.equal(f.requests.length, 1);
  await f.advance(1);
  assert.equal(f.requests.length, 2);
  f.requests[1].resolve(1);
  await flush();
  await f.advance(15000);
  assert.equal(f.requests.length, 3);
  f.poller.stop();
});

void test('one-shot reads honor cooldown without enabling background polling', async () => {
  const f = fixture(0);
  void f.poller.start();
  f.requests[0].reject(new ApiError('busy', 429, 301000));
  await flush();
  await f.poller.refresh();
  assert.equal(f.requests.length, 1);
  assert.equal(f.timers.size, 0);
  await f.advance(600000);
  await f.poller.reconnect();
  assert.equal(f.requests.length, 1);
  const read = f.poller.refresh();
  f.requests[1].resolve(1);
  await read;
  assert.equal(f.requests.length, 2);
  f.poller.stop();
});

void test('long server waits cannot overflow the browser timer into rapid retries', async () => {
  const f = fixture(),
    maxTimer = 2147483647;
  void f.poller.start();
  f.requests[0].reject(new ApiError('busy', 503, 1000 + maxTimer + 5000));
  await flush();
  assert.equal([...f.timers.values()][0].at, 1000 + maxTimer);
  await f.advance(maxTimer);
  assert.equal(f.requests.length, 1);
  await f.advance(4999);
  assert.equal(f.requests.length, 1);
  await f.advance(1);
  assert.equal(f.requests.length, 2);
  f.poller.stop();
});

void test('100 workspaces respect a five-minute server wait without additional reads', async () => {
  const clients = Array.from({ length: 100 }, () => fixture());
  const running = clients.map((f) => f.poller.start());
  for (const f of clients)
    f.requests[0].reject(new ApiError('busy', 429, 301000));
  await Promise.all(running);
  await Promise.all(clients.map((f) => f.advance(299999)));
  assert.equal(
    clients.reduce((sum, f) => sum + f.requests.length, 0),
    100,
  );
  await Promise.all(clients.map((f) => f.advance(1)));
  assert.equal(
    clients.reduce((sum, f) => sum + f.requests.length, 0),
    200,
  );
  for (const f of clients) f.poller.stop();
});

void test('on-demand lists clear old rows, time out hung reads and recover only on explicit refresh', async () => {
  const f = fixture(0, false, true);
  const first = f.poller.start();
  f.requests[0].resolve(10);
  await first;
  const refresh = f.poller.refresh();
  assert.equal(f.states.at(-1)?.data, null);
  assert.equal(f.states.at(-1)?.updatedAt, null);
  assert.equal(f.states.at(-1)?.loading, true);
  await f.advance(30000);
  await refresh;
  const error = f.states.at(-1)?.error;
  assert.ok(error instanceof ApiError);
  assert.equal(error.status, 408);
  assert.equal(f.requests[1].signal.aborted, true);
  assert.equal(f.states.at(-1)?.loading, false);
  f.requests[1].resolve(20);
  await flush();
  assert.equal(f.states.at(-1)?.data, null);
  await f.advance(3600000);
  await f.poller.wake();
  await f.poller.reconnect();
  assert.equal(f.requests.length, 2);
  assert.equal(f.timers.size, 0);
  const recovery = f.poller.refresh();
  assert.equal(f.states.at(-1)?.error, null);
  f.requests[2].resolve(30);
  await recovery;
  assert.equal(f.states.at(-1)?.data, 30);
  f.poller.stop();
});

void test('on-demand refreshes after a mutation coalesce and await the final response', async () => {
  const f = fixture(0, false, true);
  void f.poller.start();
  let settled = false;
  const changes = Promise.all(
    Array.from({ length: 100 }, () => f.poller.refresh()),
  ).then(() => {
    settled = true;
  });
  assert.equal(f.requests.length, 1);
  f.requests[0].resolve(1);
  await flush();
  assert.equal(settled, false);
  assert.equal(f.requests.length, 2);
  assert.equal(
    f.states.some((s) => s.data === 1),
    false,
  );
  f.requests[1].resolve(2);
  await changes;
  assert.equal(f.states.at(-1)?.data, 2);
  assert.equal(f.states.at(-1)?.loading, false);
  assert.equal(f.timers.size, 0);
  f.poller.stop();
});

void test('on-demand list refresh preserves server cooldown and cancellation hides late results', async () => {
  const f = fixture(0, false, true);
  void f.poller.start();
  f.requests[0].reject(new ApiError('busy', 429, 301000));
  await flush();
  const originalError = f.states.at(-1)?.error;
  await Promise.all(Array.from({ length: 100 }, () => f.poller.refresh()));
  assert.equal(f.requests.length, 1);
  assert.equal(f.states.at(-1)?.error, originalError);
  assert.equal(f.states.at(-1)?.loading, false);
  await f.advance(300000);
  assert.equal(f.requests.length, 1);
  const recovery = f.poller.refresh();
  assert.equal(f.requests.length, 2);
  f.poller.stop();
  await recovery;
  const count = f.states.length;
  assert.equal(f.requests[1].signal.aborted, true);
  f.requests[1].resolve(99);
  await flush();
  assert.equal(f.states.length, count);
  assert.equal(f.timers.size, 0);
});
