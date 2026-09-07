import test from 'node:test';
import assert from 'node:assert/strict';
import { retryAfterTime } from '../lib/retry-after';
import { api, ApiError } from '../lib/api';

void test('Retry-After handles seconds, GMT dates, server clock skew and malformed values', () => {
  const now = Date.parse('2026-09-06T10:00:00Z');
  assert.equal(retryAfterTime('300', now), now + 300000);
  assert.equal(retryAfterTime('0', now), now);
  assert.equal(
    retryAfterTime('Sun, 06 Sep 2026 10:05:00 GMT', now),
    now + 300000,
  );
  assert.equal(
    retryAfterTime(
      'Sun, 06 Sep 2026 10:05:00 GMT',
      now + 3600000,
      'Sun, 06 Sep 2026 10:00:00 GMT',
    ),
    now + 3900000,
  );
  assert.equal(
    retryAfterTime(
      'Sun, 06 Sep 2026 09:59:00 GMT',
      now,
      'Sun, 06 Sep 2026 10:00:00 GMT',
    ),
    now,
  );
  for (const value of [
    null,
    '',
    '-1',
    '1.5',
    '3e2',
    '300, 600',
    '99999999999999999999999',
    '2026-09-06',
    'Sun, 30 Feb 2026 10:05:00 GMT',
    'Sun, 06 Sep 2026 09:59:00 GMT',
  ])
    assert.equal(retryAfterTime(value, now), null, String(value));
});

void test('API retains retry hints from JSON and HTML throttling responses without replaying writes', async () => {
  const original = globalThis.fetch;
  try {
    for (const status of [429, 503])
      for (const html of [false, true]) {
        let calls = 0;
        globalThis.fetch = async () => {
          calls++;
          return new Response(
            html ? '<html>busy</html>' : JSON.stringify({ error: 'busy' }),
            { status, headers: { 'Retry-After': '300' } },
          );
        };
        const before = Date.now();
        await assert.rejects(
          api('/api/orders', { method: 'POST', body: '{}' }),
          (error: unknown) =>
            error instanceof ApiError &&
            error.status === status &&
            error.retryAt !== null &&
            error.retryAt >= before + 300000 &&
            error.retryAt <= Date.now() + 300000,
        );
        assert.equal(calls, 1);
      }
    globalThis.fetch = async () =>
      new Response('{}', { status: 403, headers: { 'Retry-After': '300' } });
    await assert.rejects(
      api('/api/orders'),
      (error: unknown) =>
        error instanceof ApiError &&
        error.status === 403 &&
        error.retryAt === null,
    );
  } finally {
    globalThis.fetch = original;
  }
});
