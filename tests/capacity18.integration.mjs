import assert from 'node:assert/strict';import * as XLSX from 'xlsx';
export async function testCapacity18({request,mf,db,base,hub,users}){
 let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},uuid=()=>crypto.randomUUID(),utc=h=>new Date(Date.now()+h*3600000).toISOString();
 async function flight(code,h){return (await request('admin','/api/flights','POST',{requestId:uuid(),code,airline:'한도 시험',origin:'CAN',destination:'ICN',departureAt:utc(h),arrivalAt:utc(h+2),cutoffAt:utc(h-2),timezone:'Asia/Shanghai',hubId:hub,status:'open',note:''})).id;}
 const fid=await flight('CAP181',8),target=await flight('CAP182',20);let f=(await request('admin','/api/flights?q=CAP181')).flights[0];await request('admin',`/api/flights/${fid}/rates`,'POST',{flightRevision:f.revision,currency:'USD',merchantUnit:'kg',merchantRate:1,driverUnit:'box',driverRate:0});f=(await request('merchant','/api/flights?q=CAP181')).flights[0];
 const make=async()=> (await request('merchant','/api/orders','POST',{...base,requestId:uuid(),flightId:fid,flightRevision:f.revision,rateRevision:f.rates[0].revision,currency:'USD',boxes:2,weight:5})).id;
 const a=await make(),b=await make(),url='/api/flight-capacity?flightId='+fid;
 const config={flightId:fid,requestId:uuid(),revision:'',kg:8,cbm:0.003,boxes:3,warningPercent:90,reason:'항공사 확인 한도'};
 await request('staff12-warehouse','/api/flight-capacity','POST',config,403);await request('merchant',url,'GET',undefined,403);await request('driver',url,'GET',undefined,403);
 await request('staff12-dispatch','/api/flight-capacity','POST',config);await request('staff12-dispatch','/api/flight-capacity','POST',config);await request('staff12-dispatch','/api/flight-capacity','POST',{...config,kg:9},409);await request('admin','/api/flight-capacity','POST',{...config,requestId:uuid()},409);
 let r=await request('staff12-warehouse',url);eq(r.summary.booked,{orders:2,boxes:4,grams:10000,volumeMm3:0,unknownWeight:0,unknownVolume:2});eq(r.limit.grams,8000);eq(r.canEdit,false);
 const concurrent={...config,requestId:uuid(),revision:config.requestId,reason:'동시 재시도'};
 const raw=body=>mf.dispatchFetch('https://test.local/api/flight-capacity',{method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':users.admin,'oai-authenticated-user-email':users.admin+'@example.test'},body:JSON.stringify(body)}).then(async r=>({status:r.status,body:await r.json()}));
 eq((await Promise.all([raw(concurrent),raw(concurrent)])).map(r=>r.status),[200,200]);
 const conflict={...concurrent,revision:concurrent.requestId};eq((await Promise.all([raw({...conflict,requestId:uuid(),kg:9}),raw({...conflict,requestId:uuid(),kg:10})])).map(r=>r.status).sort(),[200,409]);
 const download=async(path)=>{const r=await mf.dispatchFetch('https://test.local'+path,{headers:{'oai-authenticated-user-id':users.admin,'oai-authenticated-user-email':users.admin+'@example.test'}});eq(r.status,200);return new Uint8Array(await r.arrayBuffer());};
 const pack='/api/orders/'+a+'/packing',wb=XLSX.read(await download(pack+'/template'),{type:'array'}),head=n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1})[0];
 wb.Sheets['박스']=XLSX.utils.aoa_to_sheet([head('박스'),[1,2,1.8,20,10,10],[2,3,2.8,30,10,10]]);wb.Sheets['품목']=XLSX.utils.aoa_to_sheet([head('품목'),[1,'A','Goods',2,'PCS','CN','','','',''],[2,'B','Goods',3,'PCS','CN','','','','']]);
 const pf=new FormData();pf.append('file',new File([XLSX.write(wb,{type:'array',bookType:'xlsx',compression:true})],'packing.xlsx'));pf.append('mode','save');pf.append('requestId',uuid());pf.append('revision','');pf.append('reason','');await request('merchant',pack,'POST',pf);
 // Start at the isolated scan boundary; scanner authorization/lifecycle are covered by the base integration suite.
 for(const oid of [a,b])await db.prepare("INSERT INTO scans(id,orderId,stage,parcel,actorId,createdAt) VALUES(?,?,'receive',1,?,?)").bind(uuid(),oid,users.admin,utc(0)).run();
 r=await request('admin',url);eq(r.summary.booked.volumeMm3,5000000);eq(r.summary.booked.unknownVolume,1);eq(r.summary.received,{orders:2,boxes:2,grams:2000,volumeMm3:2000000,unknownWeight:1,unknownVolume:1});
 await db.prepare("INSERT INTO scans(id,orderId,stage,parcel,actorId,createdAt) VALUES(?,?,'receive',2,?,?)").bind(uuid(),a,users.admin,utc(0)).run();await db.prepare("UPDATE orders SET status='received',receivedCount=2,pickedCount=2 WHERE id=?").bind(a).run();
 const gid=(await request('admin','/api/consols','POST',{requestId:uuid(),flightId:fid,number:'CAP18-GROUP',provider:'콘솔 시험',note:''})).id;
 const action=async(action,extra={})=>request('admin','/api/consols/'+gid,'PATCH',{requestId:uuid(),revision:(await request('admin','/api/consols/'+gid)).consol.revision,action,reason:'적재 시험',...extra});
 await action('add',{orderIds:[a]});await action('seal');await action('load');r=await request('admin',url);eq(r.summary.loaded,{orders:1,boxes:2,grams:5000,volumeMm3:5000000,unknownWeight:0,unknownVolume:0});eq(r.rows.find(x=>x.id===a).canMove,0);eq((await request('admin',url+'&candidates=1')).total,1);
 const move={sourceFlightId:fid,targetFlightId:target,orderIds:[b],reason:'한도 초과 이월',offloadConfirmed:true};let preview=await request('admin','/api/rollovers','POST',{...move,action:'preview'});eq(preview.capacity.projected.boxes,2);eq(preview.capacity.projected.unknownVolume,1);
 await request('admin','/api/flight-capacity','POST',{...config,flightId:target,requestId:uuid(),revision:'',reason:'다음 항편 한도'});await request('admin','/api/rollovers','POST',{...move,action:'move',requestId:uuid(),previewToken:preview.token},409);
 preview=await request('admin','/api/rollovers','POST',{...move,action:'preview'});await request('admin','/api/rollovers','POST',{...move,action:'move',requestId:uuid(),previewToken:preview.token});eq((await request('admin',url)).summary.booked.orders,1);eq((await request('admin','/api/flight-capacity?flightId='+target)).summary.booked.orders,1);
 // More than one page: summary must include all shipments, not only the 50 displayed rows.
 f=(await request('merchant','/api/flights?q=CAP181')).flights[0];
 for(let i=0;i<50;i++)await make();r=await request('admin',url);eq(r.total,51);eq(r.rows.length,50);eq(r.summary.booked.boxes,102);eq((await request('admin',url+'&page=1')).rows.length,1);
 return checks;
}
