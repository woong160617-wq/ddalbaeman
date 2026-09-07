import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
export async function testMappings17({request,mf,db,base,hub,users}){
 let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},uuid=()=>crypto.randomUUID(),utc=h=>new Date(Date.now()+h*3600000).toISOString();
 const fid=(await request('admin','/api/flights','POST',{requestId:uuid(),code:'MAP171',airline:'엑셀 시험',origin:'CAN',destination:'ICN',departureAt:utc(8),arrivalAt:utc(10),cutoffAt:utc(6),timezone:'Asia/Shanghai',hubId:hub,status:'open',note:''})).id;
 let f=(await request('admin','/api/flights?q=MAP171')).flights[0];await request('admin',`/api/flights/${fid}/rates`,'POST',{flightRevision:f.revision,currency:'USD',merchantUnit:'kg',merchantRate:1,driverUnit:'box',driverRate:0});
 const headers=['Reference','Name','Phone','Address','From','Tel','Goods','Boxes','Kg','Ready'],
   row=['MAP-0001','고객',base.customerPhone,base.customerAddress,base.pickupAddress,base.pickupPhone,'Cotton',1,2,utc(1)];
 const make=(rows=[row],head=headers)=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Factory layout'],head,...rows]),'Factory');return new File([XLSX.write(wb,{type:'array',bookType:'xlsx',compression:true})],'factory.xlsx');};
 const inspect=new FormData();inspect.append('file',make());inspect.append('headerRow','2');const info=await request('merchant','/api/mappings/inspect','POST',inspect);eq(info.headers,headers);eq(info.count,1);
 let profile={id:uuid(),kind:'order_import',name:'공장 원본',revision:'',active:true,reason:'최초 등록',spec:{sheetName:'Factory',headerRow:2,headers,columns:Array.from({length:13},(_,i)=>({index:i<9?i:i===10?9:-1,constant:i===9?'USD':''})),timeMode:'iso',timezone:'Asia/Shanghai'}};
 let saved=await request('merchant','/api/mappings','POST',profile);eq(saved.kind,'order_import');eq((await request('merchant','/api/mappings?kind=order_import')).rows.some(r=>r.id===saved.id),true);
 await request('driver','/api/mappings?kind=order_import','GET',undefined,403);await request('merchant','/api/mappings?kind=packing_export','GET',undefined,403);
 const upload=async(who,file=make(),requestId=uuid(),revision=saved.revision,status=200)=>{const form=new FormData();form.append('file',file);form.append('requestId',requestId);form.append('flightId',fid);form.append('mappingId',saved.id);form.append('mappingRevision',revision);return request(who,'/api/bulk-orders','POST',form,status);};
 await upload('other',make(),uuid(),saved.revision,404);
 const rid=uuid(),batch=await upload('merchant',make([row,[],['MAP-0002',...row.slice(1,9),'wrong-time']]),rid);let detail=await request('merchant','/api/bulk-orders/'+batch.id);eq(detail.rows.map(r=>r.rowNumber),[3,5]);eq(detail.rows.map(r=>r.status),['valid','invalid']);eq(JSON.parse(detail.batch.mappingSnapshot).revision,saved.revision);
 await request('merchant','/api/bulk-orders/'+batch.id,'POST',{rowIds:[detail.rows[0].id]});detail=await request('merchant','/api/bulk-orders/'+batch.id);eq(detail.rows[0].status,'done');const oid=detail.rows[0].orderId;eq((await upload('merchant',make([row,[],['MAP-0002',...row.slice(1,9),'wrong-time']]),rid)).id,rid);
 let changed=[...headers];changed[2]='Changed phone';await upload('merchant',make([row],changed),uuid(),saved.revision,400);
 const originalRevision=saved.revision;profile={...profile,revision:saved.revision,name:'공장 수정',spec:{...profile.spec,timeMode:'local'},reason:'현지 시간 양식'};saved=await request('merchant','/api/mappings','POST',profile);await request('merchant','/api/mappings','POST',profile,409);
 await upload('merchant',make(),uuid(),originalRevision,409);await upload('merchant',make([row,[],['MAP-0002',...row.slice(1,9),'wrong-time']]),rid,originalRevision);
 eq((await request('merchant','/api/mappings/history?kind=order_import&id='+saved.id)).rows.length,2);
 const local=new Date(Date.now()+9*3600000).toISOString().slice(0,16).replace('T',' ');const lb=await upload('merchant',make([['MAP-0003',...row.slice(1,9),local]]));eq((await request('merchant','/api/bulk-orders/'+lb.id)).rows[0].status,'valid');
 const dup=await upload('merchant',make([row]),uuid(),saved.revision);eq((await request('merchant','/api/bulk-orders/'+dup.id)).rows[0].status,'invalid'); // ISO text rejected by local profile.
 // Custom console export adds the ordered item sheet and retains stable standard totals.
 const download=async(path)=>{const r=await mf.dispatchFetch('https://test.local'+path,{headers:{'oai-authenticated-user-id':users.admin,'oai-authenticated-user-email':users.admin+'@example.test'}});eq(r.status,200);return new Uint8Array(await r.arrayBuffer());};
 const pack='/api/orders/'+oid+'/packing',wb=XLSX.read(await download(pack+'/template'),{type:'array'}),head=n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1})[0];
 wb.Sheets['박스']=XLSX.utils.aoa_to_sheet([head('박스'),[1,2,1.8,20,10,10]]);wb.Sheets['품목']=XLSX.utils.aoa_to_sheet([head('품목'),[1,'00001','Cotton',2,'PCS','CN','012345','Cotton','','']]);
 const pf=new FormData();pf.append('file',new File([XLSX.write(wb,{type:'array',bookType:'xlsx',compression:true})],'packing.xlsx'));pf.append('mode','save');pf.append('requestId',uuid());pf.append('revision','');pf.append('reason','');await request('merchant',pack,'POST',pf);
 let ep=await request('admin','/api/mappings','POST',{id:uuid(),kind:'packing_export',name:'콘솔 A',reason:'연결',spec:{columns:[{index:2,header:'HAWB'},{index:11,header:'HS'},{index:8,header:'QTY'}]}});
 const selection={scope:'selected',orderIds:[oid]},preview=await request('admin','/api/packing-exports/preview','POST',selection),exportReq={...selection,requestId:uuid(),rows:preview.rows.map(({id,revision,lastMutation})=>({id,revision,lastMutation})),flightRevision:preview.flightRevision,mappingId:ep.id,mappingRevision:ep.revision},exportId=(await request('admin','/api/packing-exports','POST',exportReq)).id;
 const exported=XLSX.read(await download('/api/packing-exports/'+exportId),{type:'array'});eq(exported.SheetNames.includes('업체 지정 품목'),true);eq(exported.Sheets['업체 지정 품목'].B2.v,'012345');eq(exported.Sheets['업체 지정 품목'].C2.v,2);eq(exported.Sheets['취합요약'].B7.v,1);
 await request('admin','/api/mappings','POST',{...ep,active:false,reason:'새 버전 준비'});eq((await request('admin','/api/packing-exports','POST',exportReq)).id,exportId);await request('admin','/api/packing-exports','POST',{...exportReq,requestId:uuid()},409);
 const record=await db.prepare('SELECT mappingSnapshot FROM packing_exports WHERE id=?').bind(exportId).first();eq(JSON.parse(record.mappingSnapshot).revision,ep.revision);
 return checks;
}
