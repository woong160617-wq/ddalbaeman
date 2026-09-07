import assert from 'node:assert/strict';
export async function testOps11({request,db,base}) {
  let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};const uuid=()=>crypto.randomUUID();
  await request('merchant','/api/ops','GET',undefined,403);
  await request('driver','/api/ops','GET',undefined,403);
  await request(null,'/api/ops','GET',undefined,401);
  const check={kind:'integrity',note:'시험 데이터 검사',requestId:uuid()};
  const checked=await request('admin','/api/ops','POST',check);
  eq((await request('admin','/api/ops','POST',check)).id,checked.id);
  await request('admin','/api/ops','POST',{...check,note:'다른 근거'},409);
  await request('merchant','/api/ops','POST',{...check,requestId:uuid()},403);
  await request('admin','/api/ops','POST',{kind:'backup_restore',outcome:'system',note:'실제 시험 결과 기록입니다.',requestId:uuid()},400);
  await request('admin','/api/ops','POST',{kind:'backup_restore',outcome:'passed',note:'짧음',requestId:uuid()},400);
  const backup={kind:'backup_restore',outcome:'passed',note:'격리 시험 환경에서 복원한 데이터 대조 결과를 관리자가 확인했습니다.',requestId:uuid()};
  await request('admin','/api/ops','POST',backup);
  const overview=await request('admin','/api/ops');
  eq(overview.schedule,'not_configured');eq(overview.backup,'provider_unverified');
  eq(overview.checks.find(c=>c.id===checked.id).kind,'integrity');
  eq(overview.checks.find(c=>c.id===backup.requestId).outcome,'passed');
  assert.ok(overview.routes.some(r=>r.route.includes('/api/')));checks++;
  assert.ok(overview.routes.every(r=>!r.route.includes('?')&&!r.route.includes('@')&&!r.route.includes('ops11-')));checks++;
  await request('admin','/api/ops?hours=337','GET',undefined,400);
  const template=await db.prepare('SELECT id FROM orders WHERE merchantId=? LIMIT 1').bind(base.merchantId).first();
  await db.prepare(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<1005)
    INSERT INTO orders(id,reference,merchantId,merchantName,customerName,customerPhone,customerAddress,pickupAddress,pickupPhone,hubId,driverId,status,boxes,weight,items,notes,deadline,pickupAt,fee,currency,qrToken,createdAt,updatedAt,pickedCount,receivedCount,issue,lastMutation)
    SELECT 'ops11-'||n,'OPS11-'||printf('%04d',n),merchantId,merchantName,'ONLY-MERCHANT-PRIVATE',customerPhone,customerAddress,pickupAddress,pickupPhone,hubId,NULL,'pending',1,1,'OPS11TEST','',deadline,pickupAt,0,'KRW','ops11-token-'||n,'2020-01-01T00:00:00.000Z',updatedAt,0,0,'','ops11-'||n FROM orders,seq WHERE orders.id=?`).bind(template.id).run();
  const first=await request('merchant','/api/orders?q=OPS11TEST');
  eq(first.total,1005);eq(first.rows.length,50);
  const last=await request('merchant','/api/orders?q=OPS11TEST&page=20');eq(last.rows.length,5);
  const second=await request('merchant','/api/orders?q=OPS11TEST&page=1');
  eq(second.rows.some(r=>first.rows.some(a=>a.id===r.id)),false);
  eq((await request('other','/api/orders?q=OPS11TEST&viewRole=admin')).total,0);
  const driver=await request('driver','/api/orders?q=OPS11TEST');
  if(driver.rows.length){eq(driver.rows[0].qrToken,'');eq(driver.rows[0].customerPhone,'');}
  eq((await request('driver','/api/orders?q=ONLY-MERCHANT-PRIVATE')).total,0);
  const compact=await request('merchant','/api/workspace?compact=1');assert.ok(compact.orders.length<=100);assert.ok(compact.customers.length<=50);checks+=2;
  const summary=await request('merchant','/api/orders/summary');assert.ok(summary.total>=1005);checks++;
  await request('merchant','/api/orders?page=-1','GET',undefined,400);
  await request('driver','/api/customers','GET',undefined,403);
  const customer=(await request('merchant','/api/customers')).rows;
  assert.ok(customer.every(c=>c.merchantId===base.merchantId));checks++;
  const other=(await request('other','/api/customers?merchantId='+base.merchantId)).rows;
  assert.ok(other.every(c=>c.merchantId!==base.merchantId));checks++;
  const indexes=(await db.prepare('EXPLAIN QUERY PLAN SELECT * FROM orders ORDER BY createdAt DESC,id DESC LIMIT 50').all()).results;
  assert.ok(indexes.some(r=>r.detail.includes('idx_orders_created_id')));checks++;
  return checks;
}
