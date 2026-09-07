import assert from 'node:assert/strict';
export async function testWarehouse13({request,db,base,hub,secondHub}){
  let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},uuid=()=>crypto.randomUUID(),wh='staff12-warehouse';
  for(const who of ['merchant','driver'])await request(who,'/api/warehouse','GET',undefined,403);
  for(const who of ['staff12-reception','staff12-dispatch'])await request(who,'/api/warehouse','POST',{action:'bin'},403);
  const makeBin=async(code,hubId=hub)=>(await request(wh,'/api/warehouse','POST',{action:'bin',requestId:uuid(),hubId,code,name:'시험 선반 '+code})).id;
  const a=await makeBin('W13-A'),b=await makeBin('W13-B'),c=await makeBin('W13-C',secondHub);
  await request(wh,'/api/warehouse','POST',{action:'bin',requestId:uuid(),hubId:hub,code:'W13-A',name:'중복'},409);
  const oid=(await request('merchant','/api/orders','POST',{...base,boxes:3,weight:3,requestId:uuid(),items:'W13TEST'})).id;
  const order=(await request('admin','/api/orders/'+oid)).order,qr=n=>`DBM:${order.qrToken}:${n}`;
  const place=(n,binId,extra={})=>({action:'place',requestId:uuid(),code:qr(n),binId,note:'입고 배치 시험',...extra});
  await request(wh,'/api/warehouse','POST',place(1,a),409);
  // Isolated fixture starts at the receipt boundary already tested by scanning integration tests.
  await db.prepare("UPDATE orders SET status='received',pickedCount=3,receivedCount=3 WHERE id=?").bind(oid).run();
  for(const parcel of [1,2,3])for(const stage of ['pickup','receive'])await db.prepare('INSERT INTO scans(id,orderId,stage,parcel,actorId,createdAt) VALUES(?,?,?,?,?,?)').bind(uuid(),oid,stage,parcel,'test-owner',new Date().toISOString()).run();
  const first=place(1,a);await request(wh,'/api/warehouse','POST',first);await request(wh,'/api/warehouse','POST',first);
  await request(wh,'/api/warehouse','POST',{...first,note:'다른 요청'},409);
  await request(wh,'/api/warehouse','POST',place(2,a));await request(wh,'/api/warehouse','POST',place(3,b));
  await request(wh,'/api/warehouse','POST',place(1,c),409);
  const overview=await request(wh,'/api/warehouse?hubId='+hub);eq(overview.total,3);eq(overview.bins.find(x=>x.id===a).boxes,2);
  const start={action:'start_count',requestId:uuid(),binId:a,note:'정기 실사'};
  const count=(await request(wh,'/api/warehouse','POST',start)).id;await request(wh,'/api/warehouse','POST',start);
  await request(wh,'/api/warehouse','POST',{...start,requestId:uuid()},409);
  await request(wh,'/api/warehouse','POST',place(2,b),409);await request(wh,'/api/warehouse','POST',place(3,a),409);
  await request(wh,'/api/warehouse','POST',{action:'release',requestId:uuid(),code:qr(1),note:'실사 잠금 확인'},409);
  const cp='/api/warehouse/counts/'+count;
  await request(wh,cp,'POST',{action:'scan',code:qr(1)});eq((await request(wh,cp,'POST',{action:'scan',code:qr(1)})).duplicate,true);
  await request(wh,cp,'POST',{action:'scan',code:qr(3)});
  let detail=await request(wh,cp);eq(detail.summary,{expected:2,seen:2,missing:1,unexpected:1});
  await request('staff12-reception',cp,'POST',{action:'close',note:'권한 없음'},403);
  await request(wh,cp,'POST',{action:'close',note:'2번 미확인, 3번 예상 외 확인'});await request(wh,cp,'POST',{action:'close',note:'2번 미확인, 3번 예상 외 확인'});
  await request(wh,cp,'POST',{action:'scan',code:qr(2)},409);
  await request(wh,'/api/warehouse','POST',place(2,b));await request(wh,'/api/warehouse','POST',{action:'release',requestId:uuid(),code:qr(1),note:'콘솔 인계 반출'});
  eq((await request(wh,'/api/warehouse?hubId='+hub)).total,2);
  eq((await request(wh,'/api/warehouse','POST',{action:'history',code:qr(1)})).id,oid);
  eq((await request(wh,'/api/warehouse?hubId='+hub+'&countPage=1')).counts.length,0);
  eq((await request(wh,'/api/warehouse/history/'+oid+'?page=1')).rows.length,0);
  detail=await request(wh,cp);eq(detail.summary.missing,1);eq(detail.count.status,'closed');
  const history=await request(wh,'/api/warehouse/history/'+oid);eq(history.rows.length,5);eq(history.rows.some(r=>r.parcel===2&&r.fromCode==='W13-A'&&r.toCode==='W13-B'),true);
  const snapshot=(await request(wh,'/api/warehouse?hubId='+hub)).bins.find(x=>x.id===a);
  await request(wh,'/api/warehouse','POST',{action:'bin',id:a,hubId:hub,code:snapshot.code,name:snapshot.name,revision:snapshot.revision,active:false});
  await request(wh,'/api/warehouse','POST',place(1,a),409);
  eq((await request(wh,cp)).rows.filter(r=>r.expected).length,2);
  // Pagination fixture uses a valid larger order and does not fabricate out-of-range parcels.
  const large=(await request('merchant','/api/orders','POST',{...base,boxes:51,weight:51,requestId:uuid(),items:'W13PAGE'})).id;
  await db.prepare("UPDATE orders SET status='received',pickedCount=51,receivedCount=51 WHERE id=?").bind(large).run();
  for(let i=1;i<=51;i++){
    for(const stage of ['pickup','receive'])await db.prepare('INSERT INTO scans(id,orderId,stage,parcel,actorId,createdAt) VALUES(?,?,?,?,?,?)').bind(uuid(),large,stage,i,'test-owner',new Date().toISOString()).run();
    await db.prepare('INSERT INTO warehouse_positions(id,orderId,parcel,binId,placedAt,revision) VALUES(?,?,?,?,?,?)').bind(uuid(),large,i,b,new Date().toISOString(),uuid()).run();
  }
  const p0=await request(wh,'/api/warehouse?hubId='+hub+'&binId='+b),p1=await request(wh,'/api/warehouse?hubId='+hub+'&binId='+b+'&page=1');eq(p0.total,53);eq(p0.rows.length,50);eq(p1.rows.length,3);eq(p1.rows.some(r=>p0.rows.some(x=>x.orderId===r.orderId&&x.parcel===r.parcel)),false);
  eq((await request(wh,'/api/warehouse?hubId='+secondHub)).total,0);
  return checks;
}
