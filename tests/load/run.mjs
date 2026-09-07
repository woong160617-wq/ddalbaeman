import { performance } from 'node:perf_hooks';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import http from 'node:http';
import { localWorker } from '../helpers/local-worker.mjs';
import { loadSeeder } from './seed.mjs';
import { hostSample, summarize } from './metrics.mjs';
// No target URL option: only this process's isolated, loopback-only Worker is load tested.
const { worker, db } = await localWorker({ http: true });
const origin = (await worker.ready).origin;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
  throw new Error('Refusing a non-loopback test target');
const seed = await loadSeeder(db),
  reports = [];
const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
const startedAt = new Date().toISOString();
const burstOnly = Number(
  process.argv.find((a) => a.startsWith('--burst='))?.split('=')[1] || 0,
);
if (burstOnly && ![100, 200, 500, 1000].includes(burstOnly))
  throw new Error('Supported isolated burst sizes: 100, 200, 500, 1000');
const outputSuffix = burstOnly ? `-burst-${burstOnly}` : '';
const agent = new http.Agent({
  keepAlive: true,
  maxSockets: 128,
  maxFreeSockets: 128,
  timeout: 60000,
});
async function checkpoint() {
  await mkdir('outputs/load-test', { recursive: true });
  await writeFile(
    `outputs/load-test/checkpoint${outputSuffix}.json`,
    JSON.stringify({ startedAt, reports }, null, 2),
  );
}
function localRequest(userId, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const request = http.request(
      origin + path,
      {
        method: body ? 'POST' : 'GET',
        agent,
        headers: {
          'oai-authenticated-user-id': userId,
          'oai-authenticated-user-email': `${userId}@example.test`,
          ...(payload
            ? {
                'content-type': 'application/json',
                'content-length': Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            raw: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    const timer = setTimeout(
      () =>
        request.destroy(
          new Error('Request timeout including connection queue'),
        ),
      20000,
    );
    request.on('close', () => clearTimeout(timer));
    request.on('error', (error) => {
      error.reusedSocket = request.reusedSocket;
      reject(error);
    });
    request.end(payload);
  });
}
async function call(userId, path, operation, body) {
  const start = performance.now();
  try {
    const r = await localRequest(userId, path, body);
    const raw = r.raw;
    let valid = r.status >= 200 && r.status < 300,
      error = '';
    if (valid) {
      const data = JSON.parse(raw);
      valid =
        operation === 'create'
          ? typeof data.id === 'string'
          : operation === 'workspace' || operation === 'admin-workspace'
            ? data.member?.id === userId
            : operation === 'members'
              ? Array.isArray(data.members)
              : operation === 'billing'
                ? Array.isArray(data.invoices)
                : operation === 'detail'
                  ? !!data.order?.id
                  : false;
    }
    if (!valid) error = raw.slice(0, 300);
    return {
      operation,
      ms: performance.now() - start,
      ok: valid,
      status: r.status,
      bytes: Buffer.byteLength(raw),
      error,
    };
  } catch (e) {
    return {
      operation,
      ms: performance.now() - start,
      ok: false,
      status: 0,
      bytes: 0,
      error: String(e) + ' ' + String(e.cause?.code || e.code || ''),
    };
  }
}
async function measure(name, work) {
  const before = hostSample(),
    start = performance.now();
  const results = await work();
  const result = summarize(
    name,
    results,
    (performance.now() - start) / 1000,
    before,
    hostSample(),
  );
  reports.push(result);
  console.log(JSON.stringify(result));
  await checkpoint();
  return result;
}
try {
  console.log(
    'Preparing 100 synthetic shipper accounts, 5,000 orders, 1,000 saved customers in an isolated database.',
  );
  await seed.grow(100);
  for (let i = 0; i < 8; i++)
    await call(seed.merchants[i].userId, '/api/workspace', 'workspace');
  const period = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
    .format(new Date())
    .slice(0, 7);
  if (!burstOnly)
    await measure(
      '100 shippers / 60 seconds / 15-second polling + 1 order each',
      async () => {
        const start = performance.now(),
          results = [];
        const tasks = seed.merchants.map(async (m, i) => {
          const actions = [
            ...Array.from({ length: 4 }, (_, n) => ({
              at: i * 150 + n * 15000,
              operation: 'workspace',
            })),
            { at: i * 600 + 300, operation: 'create' },
            { at: i * 500 + 500, operation: 'billing' },
          ].sort((a, b) => a.at - b.at);
          for (const a of actions) {
            await sleep(start + a.at - performance.now());
            results.push(
              await call(
                m.userId,
                a.operation === 'create'
                  ? '/api/orders'
                  : a.operation === 'billing'
                    ? `/api/billing?period=${period}`
                    : '/api/workspace',
                a.operation,
                a.operation === 'create' ? seed.order(m) : undefined,
              ),
            );
          }
        });
        tasks.push(
          (async () => {
            for (let n = 0; n < 4; n++) {
              await sleep(start + n * 15000 - performance.now());
              results.push(
                await call('load-admin', '/api/workspace', 'admin-workspace'),
              );
              results.push(
                await call(
                  'load-admin',
                  '/api/members?role=merchant',
                  'members',
                ),
              );
            }
          })(),
        );
        await Promise.all(tasks);
        return results;
      },
    );
  for (const concurrency of burstOnly ? [burstOnly] : [100, 200, 500, 1000]) {
    if (concurrency > 100) {
      console.log(
        `Growing isolated fixture to ${concurrency} registered shippers.`,
      );
      await seed.grow(concurrency);
    }
    const results = await measure(
      `${concurrency} simultaneous shipper requests / 3 burst waves`,
      async () => {
        const out = [];
        for (let wave = 0; wave < 3; wave++) {
          out.push(
            ...(await Promise.all(
              seed.merchants
                .slice(0, concurrency)
                .map((m) =>
                  call(
                    m.userId,
                    wave === 2 ? `/api/orders/${m.orderId}` : '/api/workspace',
                    wave === 2 ? 'detail' : 'workspace',
                  ),
                ),
            )),
          );
          out.push(
            await call('load-admin', '/api/workspace', 'admin-workspace'),
          );
          out.push(
            await call('load-admin', '/api/members?role=merchant', 'members'),
          );
        }
        return out;
      },
    );
    if (results.errorRatePct > 5 || results.p95Ms > 10000) {
      console.log('Stopping escalation after sustained test overload.');
      break;
    }
  }
  // Concurrent writes and customer upserts are distinct from read-only dashboard polling.
  await measure('100 simultaneous order creations', () =>
    Promise.all(
      seed.merchants
        .slice(0, 100)
        .map((m) => call(m.userId, '/api/orders', 'create', seed.order(m))),
    ),
  );
  const integrity = {
    orders: (await db.prepare('SELECT COUNT(*) n FROM orders').first()).n,
    members: (
      await db
        .prepare("SELECT COUNT(*) n FROM members WHERE role='merchant'")
        .first()
    ).n,
    duplicateOrderIds: (
      await db
        .prepare('SELECT COUNT(*)-COUNT(DISTINCT id) n FROM orders')
        .first()
    ).n,
    unownedOrders: (
      await db
        .prepare(
          'SELECT COUNT(*) n FROM orders o WHERE NOT EXISTS(SELECT 1 FROM partners p WHERE p.id=o.merchantId)',
        )
        .first()
    ).n,
  };
  const report = {
    startedAt,
    finishedAt: new Date().toISOString(),
    runtime: {
      node: process.version,
      platform: process.platform,
      cpu: os.cpus()[0]?.model,
      logicalCpus: os.cpus().length,
      ramGB: Math.round(os.totalmem() / 1024 ** 3),
      mode: 'production build in isolated Miniflare/workerd, real loopback HTTP, synthetic trusted identities',
      profile: burstOnly ? `targeted-burst-${burstOnly}` : 'full',
      clientConnectionLimit: 128,
      latencyIncludesClientQueue: true,
    },
    fixture: {
      ordersPerShipper: 50,
      customersPerShipper: 10,
      finalShippers: seed.merchants.length,
    },
    reports,
    integrity,
    limitations: [
      'Not a hosted capacity guarantee or maximum member count.',
      'No WAN latency, real sign-in provider, browser rendering, R2 uploads or phone-camera workload.',
      'Local load generator and server share this PC; host CPU/memory include other applications.',
      'Cloudflare production CPU/memory/D1 quotas and geographic placement differ.',
      'Brief burst waves establish tested behavior, not endurance capacity.',
    ],
  };
  await mkdir('outputs/load-test', { recursive: true });
  await writeFile(
    `outputs/load-test/results${outputSuffix}.json`,
    JSON.stringify(report, null, 2),
  );
  console.log(`Saved outputs/load-test/results${outputSuffix}.json`);
} catch (error) {
  await checkpoint();
  throw error;
} finally {
  agent.destroy();
  await worker.dispose();
}
