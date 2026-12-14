import assert from 'node:assert/strict';
export async function testStaff12({request,db,base,hub,mf}) {
  let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;}, uuid=()=>crypto.randomUUID();
  for(const profile of ['reception','warehouse','dispatch','accounting','supervisor']) {
    const key='staff12-'+profile;
    await db.prepare("INSERT INTO members(id,name,email,role,active) VALUES(?,?,?,'admin',1)").bind(key,profile,key+'@example.test').run();
    eq((await request(key,'/api/workspace?compact=1')).member.staffProfile,'reception');
    await request('admin','/api/staff','POST',{memberId:key,profile,reason:'시험 업무 배정',revision:''});
    eq((await request(key,'/api/workspace?compact=1')).member.staffProfile,profile);
  }
  await request('merchant','/api/staff','GET',undefined,403);
  await request('staff12-supervisor','/api/staff','POST',{memberId:'staff12-reception',profile:'supervisor',reason:'확대 시도'},403);
  await request('admin','/api/staff','POST',{memberId:'test-owner',profile:'reception',reason:'소유자 권한 제거'},403);
  await request('staff12-supervisor','/api/directory/members','POST',{id:'test-owner',active:false},403);
  for(const profile of ['reception','warehouse','dispatch']) for(const url of ['/api/billing','/api/billing/report','/api/costs','/api/members','/api/ops','/api/billing/candidates']) await request('staff12-'+profile,url,'GET',undefined,403);
  await request('staff12-warehouse','/api/orders','POST',base,403);
  await request('staff12-accounting','/api/flights','POST',{},403);
  await request('staff12-reception','/api/directory/hubs','POST',{},403);
  await request('staff12-warehouse','/api/scan','POST',{stage:'receive'},400);
  await request('staff12-dispatch','/api/scan','POST',{stage:'receive'},403);
  const warehouse=await request('staff12-warehouse','/api/workspace?compact=1');
  eq(warehouse.members,[]);eq(warehouse.orders[0].fee,null);
  eq(typeof (await request('staff12-warehouse','/api/orders')).total,'number');
  const utc=h=>new Date(Date.now()+h*3600000).toISOString();
  const flight=(await request('admin','/api/flights','POST',{requestId:uuid(),code:'STF121',airline:'시험',origin:'CAN',destination:'ICN',departureAt:utc(8),arrivalAt:utc(10),cutoffAt:utc(6),timezone:'Asia/Shanghai',hubId:hub,status:'open',note:''})).id;
  const readFlight=async()=>(await request('admin','/api/flights?q=STF121')).flights.find(f=>f.id===flight);
  let f=await readFlight();
  const rate={currency:'USD',merchantRate:3.25,driverRate:1,merchantUnit:'kg',driverUnit:'box',flightRevision:f.revision,revision:''};
  await request('staff12-dispatch',`/api/flights/${flight}/rates`,'POST',rate,403);
  await request('staff12-accounting',`/api/flights/${flight}/rates`,'POST',rate,409);
  await request('staff12-accounting',`/api/flights/${flight}/rates`,'POST',rate,409);
  const own=await request('staff12-accounting','/api/staff');eq(own.approvals.length,1);eq(own.approvals[0].payload,undefined);eq((await request('staff12-reception','/api/staff')).approvals.length,0);
  const key=own.approvals[0].id;
  eq((await readFlight()).rates.length,0);
  await request('staff12-accounting','/api/approvals/'+key,'POST',{action:'approve',note:'직접 승인 시도'},403);
  await request('staff12-supervisor','/api/approvals/'+key,'POST',{action:'approve',note:'단가 검토 완료'});
  f=await readFlight();eq(f.rates[0].merchant.unitPrice,325);eq((await request('admin','/api/staff')).approvals.find(a=>a.id===key).status,'applied');
  await request('staff12-supervisor','/api/approvals/'+key,'POST',{action:'approve',note:'단가 검토 완료'});
  eq((await db.prepare('SELECT count(*) n FROM approval_effects WHERE id=?').bind(key).first()).n,1);
  // Stale review must not silently overwrite a later price.
  const stale={...rate,merchantRate:4,revision:f.rates[0].revision,flightRevision:f.revision};
  await request('staff12-accounting',`/api/flights/${flight}/rates`,'POST',stale,409);
  const staleKey=(await request('staff12-accounting','/api/staff')).approvals.find(a=>a.status==='pending').id;
  await request('admin',`/api/flights/${flight}/rates`,'POST',{...stale,merchantRate:5});
  await request('admin','/api/approvals/'+staleKey,'POST',{action:'approve',note:'오래된 요청'},409);
  eq((await readFlight()).rates[0].merchant.unitPrice,500);
  eq((await db.prepare('SELECT count(*) n FROM approval_effects WHERE id=?').bind(staleKey).first()).n,0);
  await request('admin','/api/approvals/'+staleKey,'POST',{action:'reject',note:'단가 변경으로 재요청 필요'});
  // Simultaneous approval consumes the pending request once, including its business audit.
  f=await readFlight();const concurrent={...rate,merchantRate:6,revision:f.rates[0].revision,flightRevision:f.revision};
  await request('staff12-accounting',`/api/flights/${flight}/rates`,'POST',concurrent,409);
  const raceKey=(await request('staff12-accounting','/api/staff')).approvals.find(a=>a.status==='pending').id;
  const responses=await Promise.all([1,2].map(()=>mf.dispatchFetch('https://test.local/api/approvals/'+raceKey,{method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':'test-owner@example.test'},body:JSON.stringify({action:'approve',note:'동시 검토'})}).then(async r=>({status:r.status,body:await r.text()}))));
  eq(responses.filter(r=>r.status===200).length>=1,true);eq((await db.prepare('SELECT count(*) n FROM approval_effects WHERE id=?').bind(raceKey).first()).n,1);eq((await readFlight()).rates[0].merchant.unitPrice,600);
  eq(responses.every(r=>[200,409].includes(r.status)),true);
  // Contract approval preserves minor-unit pricing and routes the exact contract identity.
  f=await readFlight();
  const minute=h=>new Date(Math.floor((Date.now()+h*3600000)/60000)*60000).toISOString();
  const contract={requestId:uuid(),flightRevision:f.revision,merchantId:base.merchantId,currency:'USD',name:'승인 시험 계약',validFrom:minute(-1),validUntil:minute(48),active:1,unit:'kg',tiers:[{upTo:null,unitPrice:550}]};
  await request('staff12-accounting',`/api/flights/${flight}/contracts`,'POST',contract,409);
  let ck=(await request('staff12-accounting','/api/staff')).approvals.find(a=>a.kind==='contract'&&a.status==='pending').id;
  await request('admin','/api/approvals/'+ck,'POST',{action:'approve',note:'계약 기간·단가 확인'});
  const saved=await db.prepare('SELECT * FROM flight_contracts WHERE id=?').bind(contract.requestId).first();eq(JSON.parse(saved.tiers)[0].unitPrice,550);
  f=await readFlight();
  await request('staff12-accounting',`/api/flights/${flight}/contracts/${contract.requestId}`,'PATCH',{...contract,flightRevision:f.revision,revision:saved.revision,tiers:[{upTo:null,unitPrice:575}]},409);
  ck=(await request('staff12-accounting','/api/staff')).approvals.find(a=>a.kind==='contract'&&a.status==='pending').id;
  await request('admin','/api/approvals/'+ck,'POST',{action:'approve',note:'계약 변경 승인'});
  eq(JSON.parse((await db.prepare('SELECT tiers FROM flight_contracts WHERE id=?').bind(contract.requestId).first()).tiers)[0].unitPrice,575);
  const receptionFlight=(await request('staff12-reception','/api/flights?q=STF121&merchantId='+base.merchantId)).flights[0];
  eq(receptionFlight.rates[0].contract.id,contract.requestId);
  eq(receptionFlight.rates[0].driver,undefined);
  const receiptOrder=await request('staff12-reception','/api/orders','POST',{...base,weight:1,boxes:1,quotedAmount:575,requestId:uuid(),flightId:flight,currency:'USD',flightRevision:receptionFlight.revision,rateRevision:receptionFlight.rates[0].revision,contractId:receptionFlight.rates[0].contract.id,contractRevision:receptionFlight.rates[0].contract.revision});
  eq(typeof receiptOrder.id,'string');
  // Compensation remains unresolved until an authorized review records it.
  const oid=(await request('merchant','/api/orders','POST',{...base,requestId:uuid(),items:'STAFF12 보상'})).id;
  for(const profile of ['dispatch','accounting','reception','warehouse','supervisor']) {
    const {handover}=await request('staff12-'+profile,'/api/orders/'+oid);
    eq('packing' in handover,['reception','warehouse','supervisor'].includes(profile));
  }
  const claim=(await request('merchant','/api/claims','POST',{requestId:uuid(),orderId:oid,kind:'damage',description:'승인 시험',parcels:[1]})).id;
  const cd=(await request('staff12-accounting','/api/claims/'+claim)).claim;
  await request('staff12-accounting','/api/claims/'+claim,'POST',{requestId:uuid(),revision:cd.revision,action:'resolve',resolution:'compensation',amount:1000,transactionRef:'STAFF12-PAID',note:'실제 보상 이체 내역 대조'},409);
  eq((await request('admin','/api/claims/'+claim)).claim.status,'open');
  const compKey=(await request('staff12-accounting','/api/staff')).approvals.find(a=>a.kind==='compensation'&&a.status==='pending').id;
  await request('admin','/api/approvals/'+compKey,'POST',{action:'approve',note:'보상 확인번호 대조 완료'});
  eq((await request('admin','/api/claims/'+claim)).claim.status,'resolved');
  eq((await request('admin','/api/claims/'+claim)).claim.amount,1000);
  // Cancellation approval preserves an issued invoice until review applies.
  const inv=uuid();
  await db.prepare("INSERT INTO invoices(id,number,partnerId,partnerName,direction,currency,mode,period,dueDate,total,paid,status,memo,createdBy,createdAt,lastMutation) VALUES(?,?,?,'시험 화주','receivable','KRW','monthly','2026-09','2026-09-30',1000,0,'issued','','test-owner',?,?)").bind(inv,'STAFF12-'+inv,base.merchantId,new Date().toISOString(),uuid()).run();
  await request('staff12-accounting','/api/billing/'+inv,'PATCH',{reason:'중복 명세서 취소 검토'},409);
  eq((await request('admin','/api/billing/'+inv)).invoice.status,'issued');
  const invKey=(await request('staff12-accounting','/api/staff')).approvals.find(a=>a.status==='pending'&&a.kind==='invoice_void').id;
  await request('admin','/api/approvals/'+invKey,'POST',{action:'approve',note:'원본 대조 완료'});
  eq((await request('admin','/api/billing/'+inv)).invoice.status,'void');
  return checks;
}
