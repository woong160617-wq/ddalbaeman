import assert from 'node:assert/strict';
import { localWorker } from '../helpers/local-worker.mjs';

// Fresh, non-persistent D1/R2 only. No customer files, production URL or credentials.
const { worker, db } = await localWorker({});
try {
  const run = (sql) => db.prepare(sql).run();
  const scalar = (sql) => db.prepare(sql).first('n');
  const bytes = async () =>
    (await run('SELECT count(*) FROM orders')).meta.size_after;
  const baseline = await bytes();
  await run(
    "INSERT INTO hubs(id,name,company,address,phone,cutoff) VALUES ('h','Demo','Demo','Demo','000','20:00')",
  );
  await run(
    "INSERT INTO partners(id,kind,name,phone,address,hubId) VALUES ('m','merchant','Demo','000','Demo','h'),('d','driver','Courier','000','Demo','h')",
  );
  await run(
    "INSERT INTO members(id,name,email,role,partnerId) VALUES ('year-driver','Courier','year@example.test','driver','d')",
  );
  // 100 orders per day, two boxes and six events per completed order.
  for (let start = 0; start < 365; start += 5) {
    await run(`WITH RECURSIVE seq(i) AS (SELECT ${start * 100} UNION ALL SELECT i+1 FROM seq WHERE i<${(start + 5) * 100 - 1}),
    t AS (SELECT i,strftime('%Y-%m-%dT%H:%M:%fZ','2025-01-01', (i/100)||' days',(i%100)||' minutes') stamp FROM seq)
    INSERT INTO orders(id,reference,merchantId,merchantName,customerName,customerPhone,customerAddress,pickupAddress,pickupPhone,hubId,driverId,status,boxes,weight,items,deadline,pickupAt,fee,qrToken,createdAt,updatedAt,pickedCount,receivedCount,lastMutation)
    SELECT lower(hex(randomblob(16))),'TEST-'||i,'m','Test','Customer '||i,'000','Sample street 120','Sample pickup 10','000','h','d','received',2,3.4,'Sample goods',stamp,stamp,5000,hex(randomblob(16)),stamp,stamp,2,2,hex(randomblob(16)) FROM t`);
    const span = `WHERE o.rowid BETWEEN ${start * 100 + 1} AND ${(start + 5) * 100}`;
    await run(`INSERT INTO scans(id,orderId,stage,parcel,actorId,createdAt)
      SELECT hex(randomblob(16)),o.id,s.value,b.value,'year-driver',o.createdAt FROM orders o,
      json_each('["pickup","receive"]') s,json_each('[1,2]') b ${span}`);
    await run(`INSERT INTO events(id,orderId,actorName,action,detail,createdAt)
      SELECT hex(randomblob(16)),o.id,'Demo',s.value,o.reference,o.createdAt FROM orders o,
      json_each('["book","assign","pickup 1","pickup 2","receive 1","receive 2"]') s ${span}`);
  }
  const counts = {};
  for (const name of ['orders', 'scans', 'events'])
    counts[name] = await scalar('SELECT COUNT(*) n FROM ' + name);
  assert.deepEqual(counts, { orders: 36500, scans: 146000, events: 219000 });
  console.log({ counts, baselineBytes: baseline, dbBytes: await bytes() });
  await run(`INSERT INTO orders(id,reference,merchantId,merchantName,customerName,customerPhone,customerAddress,pickupAddress,pickupPhone,hubId,driverId,status,boxes,weight,items,deadline,pickupAt,qrToken,createdAt,updatedAt,lastMutation)
    VALUES ('active','TODAY','m','Demo','Customer','000','Demo','Demo','000','h','d','assigned',1,1,'Demo','2026-01-01','2026-01-01','TODAY','2026-01-01','2026-01-01','active')`);
  for (const compact of [1, 0]) {
    const times = [];
    for (let sample = 0; sample < 5; sample++) {
      const start = performance.now();
      const res = await worker.dispatchFetch(
        'https://test.local/api/workspace?compact=' + compact,
        {
          headers: {
            'oai-authenticated-user-id': 'year-driver',
            'oai-authenticated-user-email': 'year@example.test',
          },
        },
      );
      const payload = await res.json();
      assert.equal(res.status, 200, JSON.stringify(payload.error));
      assert.equal(
        payload.orders[0].reference,
        'TODAY',
        'Active assignment hidden by old deliveries',
      );
      assert.equal(payload.orders.length, compact ? 100 : 1000);
      times.push(Math.round(performance.now() - start));
    }
    console.log({ compact, ms: times });
  }
} finally {
  await worker.dispose();
}
