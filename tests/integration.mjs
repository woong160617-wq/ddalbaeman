import { testOperations } from './operations.integration.mjs';
import { testOps11 } from './ops11.integration.mjs';
import { testStaff12 } from './staff12.integration.mjs';
import { testWarehouse13 } from './warehouse13.integration.mjs';
import { testCredit14 } from './credit14.integration.mjs';
import { createTestRuntime } from './helpers/test-runtime.mjs';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import { testBilling } from './billing.integration.mjs';
import { testRegistration } from './registration.integration.mjs';
import { testFlights } from './flights.integration.mjs';
import { testTracking } from './tracking.integration.mjs';
import { testPacking } from './packing.integration.mjs';
import { testWaybills } from './waybills.integration.mjs';
import { testWeights } from './weights.integration.mjs';
import { testAbout } from './about.integration.mjs';
import { testLanguagePages } from './language-pages.integration.mjs';

// Isolated real Worker + D1 + R2. Never uses the local developer or hosted database.
const buildRoot = path.resolve('dist/server');
const moduleFiles = (await readdir(buildRoot, { recursive: true }))
  .filter((f) => f.endsWith('.js'))
  .sort((a, b) =>
    a === 'index.js' ? -1 : b === 'index.js' ? 1 : a.localeCompare(b),
  );
const mf = createTestRuntime({
  modules: moduleFiles.map((f) => ({
    type: 'ESModule',
    path: path.join(buildRoot, f),
  })),
  modulesRoot: buildRoot,
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['FILES'],
  bindings: { BOOTSTRAP_OWNER_EMAIL: 'test-owner@example.test' },
});
let assertions = 0;
const users = {
  admin: 'test-owner',
  merchant: 'test-merchant',
  other: 'test-other',
  driver: 'test-driver',
  driver2: 'test-driver-2',
};
async function request(
  who,
  url,
  method = 'GET',
  body,
  expected = 200,
  extra = {},
) {
  const headers = { ...extra };
  if (who) {
    headers['oai-authenticated-user-id'] = users[who] || who;
    headers['oai-authenticated-user-email'] =
      (users[who] || who) + '@example.test';
  }
  let payload;
  if (body instanceof FormData) {
    const encoded = new Request('https://test.local', { method: 'POST', body });
    headers['content-type'] = encoded.headers.get('content-type');
    payload = await encoded.arrayBuffer();
  } else if (body) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const r = await mf.dispatchFetch('https://test.local' + url, {
    method,
    headers,
    ...(payload ? { body: payload } : {}),
  });
  const data = await r.json();
  if (Array.isArray(expected))
    assert.ok(
      expected.includes(r.status),
      method + ' ' + url + ' ' + r.status + ' ' + JSON.stringify(data),
    );
  else
    assert.equal(
      r.status,
      expected,
      `${method} ${url}: ${JSON.stringify(data)}`,
    );
  assertions++;
  return data;
}
const uuid = () => crypto.randomUUID();
try {
  const db = await mf.getD1Database('DB');
  for (const file of (await readdir('drizzle'))
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const sql = await readFile(path.join('drizzle', file), 'utf8');
    for (const part of sql
      .split('--> statement-breakpoint')
      .filter((s) => s.trim()))
      await db.prepare(part.trim()).run();
  }
  await request(null, '/api/workspace', 'GET', undefined, 401);
  await request('merchant', '/api/workspace', 'GET', undefined, 403);
  const initial = await request('admin', '/api/workspace');
  assert.equal(initial.member.role, 'admin');
  assertions++;
  await request('merchant', '/api/workspace', 'GET', undefined, 403);
  const hub = (
    await request('admin', '/api/directory/hubs', 'POST', {
      name: '시험 인천센터',
      kind: 'home',
      company: '시험 특송',
      address: '인천 시험 주소',
      phone: '010-0000-0000',
      cutoff: '22:00',
      timezone: 'Asia/Seoul',
    })
  ).id;
  const secondHub = (
    await request('admin', '/api/directory/hubs', 'POST', {
      name: '시험 평택센터',
      company: '시험 특송',
      address: '평택 시험 주소',
      phone: '01000000000',
      cutoff: '20:00',
      timezone: 'Asia/Seoul',
    })
  ).id;
  async function partner(kind, name) {
    return (
      await request('admin', '/api/directory/partners', 'POST', {
        kind,
        name,
        phone: '01000000000',
        address: '서울 시험 주소',
        hubId: hub,
        vehicle: kind === 'driver' ? '1톤 시험차량' : '',
        capacity: 2,
        active: true,
        available: true,
      })
    ).id;
  }
  const merchant = await partner('merchant', '시험 공장'),
    other = await partner('merchant', '다른 시험 공장'),
    driver = await partner('driver', '시험 기사'),
    driver2 = await partner('driver', '시험 기사 2');
  async function join(user, pid) {
    const invitation = await request('admin', '/api/invites', 'POST', {
      partnerId: pid,
    });
    await request(user, '/api/invites', 'POST', {
      action: 'accept',
      token: invitation.token,
    });
    return invitation;
  }
  const invitation = await join('merchant', merchant);
  await request(
    'unused-user',
    '/api/invites',
    'POST',
    { action: 'accept', token: invitation.token },
    400,
  );
  await join('other', other);
  await join('driver', driver);
  await join('driver2', driver2);
  await request(
    'merchant',
    '/api/directory/hubs',
    'POST',
    { name: '침입' },
    403,
  );
  await request('driver', '/api/orders', 'POST', {}, 403);
  const base = {
    requestId: uuid(),
    merchantId: merchant,
    customerName: '시험 고객',
    customerPhone: '010-1111-2222',
    customerAddress: '고객 시험 주소',
    pickupAddress: '서울 성동구 시험 공장 3층',
    pickupPhone: '01000000000',
    hubId: hub,
    boxes: 2,
    weight: 3.4,
    items: '시험 화물',
    notes: '시험 주의사항',
    deadline: new Date(Date.now() + 7200000).toISOString(),
    pickupAt: new Date(Date.now() - 60000).toISOString(),
    fee: 30000,
    saveCustomer: true,
  };
  await request('merchant', '/api/orders', 'POST', { ...base, boxes: -1 }, 400);
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...base, deadline: new Date(Date.now() - 1000).toISOString() },
    400,
  );
  const orderId = (await request('merchant', '/api/orders', 'POST', base)).id;
  assert.equal(
    (await request('merchant', '/api/orders', 'POST', base)).id,
    orderId,
  );
  assertions++;
  assert.equal(
    (await request('merchant', '/api/workspace')).customers.length,
    1,
  );
  assertions++;
  await request('other', `/api/orders/${orderId}`, 'GET', undefined, 403);
  const offered = (await request('driver', '/api/workspace')).orders.find(
    (o) => o.id === orderId,
  );
  const stop = async (who) =>
    (await request(who, '/api/workspace?compact=1')).hubs.find(
      (h) => h.id === hub,
    );
  assert.equal((await stop('admin')).kind, 'home');
  assert.equal((await stop('merchant')).address, '');
  assert.equal((await stop('driver')).phone, '');
  assert.equal(offered.pickupAddress, '');
  assertions += 4;
  assert.equal(offered.qrToken, '');
  assert.equal(offered.customerPhone, '');
  assert.equal(offered.pickupPhone, '');
  assertions += 3;
  // Race two eligible drivers for one order. Exactly one wins the conditional update.
  const eta = new Date(Date.now() + 3600000).toISOString();
  const race = await Promise.all(
    ['driver', 'driver2'].map(async (who) => {
      const r = await mf.dispatchFetch(
        'https://test.local/api/orders/' + orderId,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            'oai-authenticated-user-id': users[who],
            'oai-authenticated-user-email': users[who] + '@example.test',
          },
          body: JSON.stringify({ action: 'claim', eta }),
        },
      );
      return { who, status: r.status };
    }),
  );
  assert.deepEqual(
    race.map((x) => x.status).sort((a, b) => a - b),
    [200, 409],
  );
  assertions++;
  const winner = race.find((x) => x.status === 200).who;
  const loser = race.find((x) => x.status === 409).who;
  assert.equal((await stop(winner)).address, '인천 시험 주소');
  assert.equal((await stop(loser)).address, '');
  assertions += 2;
  const detail = await request(winner, `/api/orders/${orderId}`),
    token = detail.order.qrToken;
  await request(loser, `/api/orders/${orderId}`, 'GET', undefined, 403);
  await request(
    winner,
    `/api/orders/${orderId}`,
    'PATCH',
    { action: 'arrive' },
    400,
  );
  const oid2 = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
      customerAddress: '최신 고객 주소',
    })
  ).id;
  await request(
    winner,
    `/api/orders/${oid2}`,
    'PATCH',
    { action: 'claim', eta },
    409,
  );
  const customers = (await request('merchant', '/api/workspace')).customers;
  assert.equal(customers.length, 1);
  assert.equal(customers[0].address, '최신 고객 주소');
  assertions += 2;
  const pdf = new FormData();
  pdf.append(
    'file',
    new File(['%PDF-1.4\n% packing test\n%%EOF'], '패킹리스트.pdf', {
      type: 'application/pdf',
    }),
  );
  const file = await request(
    'merchant',
    `/api/orders/${orderId}/files`,
    'POST',
    pdf,
  );
  const raw = await mf.dispatchFetch(
    'https://test.local/api/files/' + file.id,
    {
      headers: {
        'oai-authenticated-user-id': users[winner],
        'oai-authenticated-user-email': users[winner] + '@example.test',
      },
    },
  );
  assert.equal(raw.status, 200);
  assert.match(raw.headers.get('content-disposition'), /^attachment/);
  assert.match(await raw.text(), /%PDF/);
  assertions += 3;
  await request('other', `/api/files/${file.id}`, 'GET', undefined, 403);
  const bad = new FormData();
  bad.append(
    'file',
    new File(['<script>test</script>'], 'packing.pdf', {
      type: 'application/pdf',
    }),
  );
  await request('merchant', `/api/orders/${orderId}/files`, 'POST', bad, 400);
  await request(
    winner,
    '/api/scan',
    'POST',
    { code: `DBM:${token}:1`, stage: 'receive', hubId: hub },
    403,
  );
  await request(
    winner,
    '/api/scan',
    'POST',
    { code: `DBM:${token}:0`, stage: 'pickup' },
    400,
  );
  await request(
    winner,
    '/api/scan',
    'POST',
    { code: `DBM:${token}:3`, stage: 'pickup' },
    404,
  );
  await request(winner, '/api/scan', 'POST', {
    code: `DBM:${token}:1`,
    stage: 'pickup',
  });
  assert.equal(
    (
      await request(winner, '/api/scan', 'POST', {
        code: `DBM:${token}:1`,
        stage: 'pickup',
      })
    ).duplicate,
    true,
  );
  assertions++;
  await request(
    'merchant',
    `/api/orders/${orderId}`,
    'PATCH',
    { action: 'cancel', reason: '수거 중 취소' },
    400,
  );
  await request(winner, '/api/scan', 'POST', {
    code: `https://test.local/?scan=${encodeURIComponent(`DBM:${token}:2`)}`,
    stage: 'pickup',
  });
  assert.equal(
    (await request(winner, `/api/orders/${orderId}`)).order.status,
    'picked_up',
  );
  assertions++;
  await request(winner, `/api/orders/${orderId}`, 'PATCH', {
    action: 'issue',
    reason: '포장 확인 필요',
  });
  await request(
    winner,
    `/api/orders/${orderId}`,
    'PATCH',
    { action: 'resolve', reason: '기사 임의 해결' },
    403,
  );
  await request('admin', `/api/orders/${orderId}`, 'PATCH', {
    action: 'resolve',
    reason: '포장 확인 완료',
  });
  await request(winner, `/api/orders/${orderId}`, 'PATCH', {
    action: 'arrive',
  });
  await request(
    'admin',
    '/api/scan',
    'POST',
    { code: `DBM:${token}:1`, stage: 'receive', hubId: secondHub },
    400,
  );
  await request('admin', '/api/scan', 'POST', {
    code: `DBM:${token}:1`,
    stage: 'receive',
    hubId: hub,
  });
  await request('admin', '/api/scan', 'POST', {
    code: `DBM:${token}:2`,
    stage: 'receive',
    hubId: hub,
  });
  const complete = await request('merchant', `/api/orders/${orderId}`);
  assert.equal((await stop(winner)).address, '');
  assertions++;
  assert.equal(complete.order.status, 'received');
  assert.equal(complete.order.receivedCount, 2);
  assert.equal(complete.order.pickedCount, 2);
  assert.equal(complete.attachments.length, 1);
  assert.ok(complete.events.length >= 8);
  assertions += 5;
  await request(
    'admin',
    `/api/orders/${orderId}`,
    'PATCH',
    { action: 'cancel', reason: '완료 취소' },
    400,
  );
  await request(winner, `/api/orders/${oid2}`, 'PATCH', {
    action: 'claim',
    eta,
  });
  await request(
    'admin',
    '/api/directory/partners',
    'POST',
    {
      ...(await request('admin', '/api/workspace')).partners.find(
        (p) => p.id === (winner === 'driver' ? driver : driver2),
      ),
      hubId: secondHub,
      active: true,
      available: true,
    },
    400,
  );
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...base, requestId: uuid() },
    403,
    { Origin: 'https://foreign.example' },
  );
  await request('admin', '/api/demo', 'POST', {}, 400);
  const chinaHub = (
    await request('admin', '/api/directory/hubs', 'POST', {
      name: '义乌入库仓',
      company: '中韩特送',
      address: '中国浙江省义乌市 测试地址',
      phone: '+86 13800000000',
      cutoff: '22:00',
      timezone: 'Asia/Shanghai',
    })
  ).id;
  const chinaOrder = (
    await request('merchant', '/api/orders', 'POST', {
      ...base,
      requestId: uuid(),
      hubId: chinaHub,
      customerName: '王先生',
      customerPhone: '+86 13800000000',
      currency: 'CNY',
      fee: 19.9,
    })
  ).id;
  const chinaDetail = await request('merchant', `/api/orders/${chinaOrder}`);
  assert.equal(chinaDetail.order.currency, 'CNY');
  assert.equal(chinaDetail.order.fee, 1990);
  assert.equal(chinaDetail.order.customerPhone, '+8613800000000');
  assertions += 3;
  await request(
    'merchant',
    '/api/orders',
    'POST',
    { ...base, requestId: uuid(), currency: 'CNY', fee: 19.999 },
    400,
  );
  const billingChecks = await testBilling({
    request,
    mf,
    users,
    db,
    base,
    merchant,
    other,
    driver,
    driver2,
    winner,
    orderId,
    oid2,
    chinaOrder,
  });
  assertions += billingChecks;
  const registrationChecks = await testRegistration({
    request,
    mf,
    users,
    db,
    hub,
    merchant,
  });
  assertions += registrationChecks;
  const flightChecks = await testFlights({
    request,
    mf,
    users,
    db,
    base,
    merchant,
    other,
    driver,
    hub,
    secondHub,
  });
  assertions += flightChecks;
  const trackingChecks = await testTracking({
    request,
    mf,
    users,
    db,
    base,
    merchant,
    other,
    driver,
    hub,
    secondHub,
  });
  assertions += trackingChecks;
  const packingChecks = await testPacking({
    request,
    mf,
    users,
    db,
    base,
    merchant,
    other,
    hub,
    driver,
  });
  assertions += packingChecks;
  const waybillChecks = await testWaybills({
    request,
    mf,
    users,
    db,
    base,
    driver,
    hub,
  });
  assertions += waybillChecks;
  const weightChecks = await testWeights({ request, db, base, hub, driver });
  assertions += weightChecks;
  const tariffChecks = await testTariffs({ request, db, base, hub, driver });
  assertions += tariffChecks;
  const contractChecks = await testContracts({
    request,
    db,
    base,
    hub,
    driver,
    mf,
    users,
  });
  assertions += contractChecks;
  const measurementChecks = await testRemeasurements({
    request,
    db,
    base,
    hub,
    driver,
    mf,
    users,
  });
  assertions += measurementChecks;
  const costChecks = await testCosts({
    request,
    db,
    base,
    hub,
    driver,
    mf,
    users,
  });
  assertions += costChecks;
  const consolChecks = await testConsols({
    request,
    db,
    base,
    hub,
    driver,
    mf,
    users,
  });
  assertions += consolChecks;
  const operationsChecks = await testOperations({
    request,
    mf,
    db,
    users,
    base,
    hub,
    driver,
  });
  assertions += operationsChecks;
  const ops11Checks = await testOps11({ request, db, base });
  assertions += ops11Checks;
  const staff12Checks = await testStaff12({ request, db, base, hub, mf });
  assertions += staff12Checks;
  const warehouse13Checks = await testWarehouse13({
    request,
    db,
    base,
    hub,
    secondHub,
  });
  assertions += warehouse13Checks;
  const credit14Checks = await testCredit14({ request, mf, db, base, hub });
  assertions += credit14Checks;
  const ledger15Checks = await testLedger15({ request, mf, db, base, hub });
  assertions += ledger15Checks;
  const customs16Checks = await testCustoms16({
    request,
    mf,
    db,
    base,
    hub,
    users,
  });
  assertions += customs16Checks;
  assertions += await testMappings17({ request, mf, db, base, hub, users });
  assertions += await testCapacity18({ request, mf, db, base, hub, users });
  assertions += await testHardware19({ request, mf, db, base, users });
  assertions += await testIntegrations20({ request, mf, db, base, hub, users });
  assertions += await testAbout({ mf });
  await testSharing({ request, db, base, join });
  await testDispatch({ request, base, join });
  await testRobots({ request, db, base });
  await testTrade({ request, db, base, hub, mf, users, join });
  assertions += await testLanguagePages({ mf });
  for (const route of [
    '/',
    '/admin',
    '/merchant',
    '/driver',
    '/signup',
    '/share',
    '/merchant/app',
    '/settlement/print',
    '/remeasurements/test/print',
    '/costs/test/print',
    '/costs/report/print',
    '/billing/test/print',
    '/notices/test/print',
    '/delivery/test/print',
    '/track',
    '/labels/test',
    '/labels/test/print',
  ]) {
    const response = await mf.dispatchFetch('https://test.local' + route);
    assert.equal(response.status, 200, route);
    assertions++;
    await response.text();
  }
  console.log(
    `PASS: ${assertions} checks — real Worker API, D1, R2, authorization, concurrent claims, customer upsert, QR counts, wrong hub, lifecycle, and SSR routes.`,
  );
} finally {
  await mf.dispose();
}
import { testTrade } from './trade.integration.mjs';
import { testRobots } from './robots.integration.mjs';
import { testSharing } from './sharing.integration.mjs';
import { testDispatch } from './dispatch.integration.mjs';
import { testTariffs } from './tariffs.integration.mjs';
import { testLedger15 } from './ledger15.integration.mjs';
import { testCustoms16 } from './customs16.integration.mjs';
import { testMappings17 } from './mappings17.integration.mjs';
import { testCapacity18 } from './capacity18.integration.mjs';
import { testHardware19 } from './hardware19.integration.mjs';
import { testIntegrations20 } from './integrations20.integration.mjs';
import { testContracts } from './contracts.integration.mjs';
import { testRemeasurements } from './remeasurements.integration.mjs';
import { testCosts } from './costs.integration.mjs';
import { testConsols } from './consols.integration.mjs';
