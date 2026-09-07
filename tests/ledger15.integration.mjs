import assert from 'node:assert/strict';
export async function testLedger15({request,db,base,hub,mf}){
 let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},uuid=()=>crypto.randomUUID(),today=new Date(Date.now()+9*3600000).toISOString().slice(0,10),current=today.slice(0,7),previous=new Date(Date.UTC(Number(current.slice(0,4)),Number(current.slice(5,7))-2,1)).toISOString().slice(0,7),who='ledger15-merchant';
 const merchant=(await request('admin','/api/directory/partners','POST',{kind:'merchant',name:'전표 시험 화주',phone:'13800000000',address:'광저우',hubId:hub,capacity:100,available:true,active:true,vehicle:''})).id;
 const invite=await request('admin','/api/invites','POST',{partnerId:merchant});await request(who,'/api/invites','POST',{action:'accept',token:invite.token});
 const order=async(fee)=>(await request(who,'/api/orders','POST',{...base,requestId:uuid(),merchantId:merchant,currency:'USD',fee,boxes:1,weight:1,items:'LEDGER15',saveCustomer:false})).id;
 const invoiceBody=async(fee,period=previous)=>({requestId:uuid(),partnerId:merchant,direction:'receivable',currency:'USD',mode:'per_order',period,dueDate:today,lines:[{orderId:await order(fee),amount:fee}],memo:'마감 시험'});
 const invoiceId=(await request('admin','/api/billing','POST',await invoiceBody(10))).id,second=(await request('admin','/api/billing','POST',await invoiceBody(20))).id,invoice=()=>request('admin','/api/billing/'+invoiceId),credit=async()=>(await request(who,'/api/credit')).balances.find(x=>x.currency==='USD');
 const make=(kind,dir,amount)=>({requestId:uuid(),invoiceId,kind,direction:dir,amount,period:current,dueDate:today,reason:'정산 근거 확인',reference:'LEDGER15-'+uuid()});
 const refund=make('refund','payable',3);await request(who,'/api/ledger','POST',refund,403);await request('staff12-accounting','/api/ledger','POST',refund,403);await request('admin','/api/ledger','POST',refund);await request('admin','/api/ledger','POST',refund);await request('admin','/api/ledger','POST',{...refund,amount:2},409);
 const rid=refund.requestId,detail=id=>request('admin','/api/ledger/'+id),r=async()=>(await detail(rid)).voucher;
 await request('admin','/api/ledger','POST',make('refund','payable',8),409);await request('admin','/api/ledger','POST',make('refund','receivable',1),400);
 const debit=make('adjustment','receivable',2);await request('admin','/api/ledger','POST',debit);
 eq((await credit()).exposure,3200);eq((await credit()).refundDue,300);eq((await invoice()).invoice.total,1000);
 await request('other','/api/ledger/'+rid,'GET',undefined,403);await request('driver','/api/ledger/'+rid,'GET',undefined,403);await request('staff12-reception','/api/ledger','GET',undefined,403);
 eq((await request(who,'/api/ledger?period='+current+'&partnerId=other')).rows.every(v=>v.partnerId===merchant),true);eq((await request('driver','/api/ledger?period='+current)).rows.length,0);await request(who,'/api/ledger/report','GET',undefined,403);
 const settle=async(id,amount,kind='cash',extra={})=>{const v=(await detail(id)).voucher;return{requestId:uuid(),revision:v.revision,kind,amount,businessDate:today,reference:'TX15-'+uuid(),reason:'거래 증빙 확인',...extra};};
 const offset=await settle(rid,2,'offset',{targetType:'invoice',targetId:invoiceId});await request('admin','/api/ledger/'+rid,'POST',offset);await request('admin','/api/ledger/'+rid,'POST',offset);eq((await invoice()).invoice.paid,200);eq((await invoice()).offsets.length,1);eq((await r()).settled,200);eq((await credit()).exposure,3000);eq((await invoice()).payments.length,0);
 const invalid=await settle(rid,2,'offset',{targetType:'invoice',targetId:invoiceId});await request('admin','/api/ledger/'+rid,'POST',invalid,409);eq((await invoice()).invoice.paid,200);
 const same=await settle(rid,1,'offset',{targetType:'voucher',targetId:rid});await request('admin','/api/ledger/'+rid,'POST',same,400);
 const voucherOffset=await settle(rid,1,'offset',{targetType:'voucher',targetId:debit.requestId});await request('admin','/api/ledger/'+rid,'POST',voucherOffset);eq((await detail(debit.requestId)).voucher.settled,100);eq((await r()).settled,300);
 const cash=await settle(debit.requestId,1);await request('admin','/api/ledger/'+debit.requestId,'POST',cash);await request('admin','/api/ledger/'+debit.requestId,'POST',cash);eq((await detail(debit.requestId)).voucher.settled,200);eq((await credit()).exposure,2800);
 // Concurrent clearing must neither overdraw the voucher nor increment invoice twice.
 const race=make('refund','payable',1);await request('admin','/api/ledger','POST',race);const pa=await settle(race.requestId,1,'offset',{targetType:'invoice',targetId:invoiceId}),pb={...pa,requestId:uuid(),reference:'other'};
 const results=await Promise.all([pa,pb].map(d=>mf.dispatchFetch('https://test.local/api/ledger/'+race.requestId,{method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':'test-owner@example.test'},body:JSON.stringify(d)}).then(async r=>({status:r.status,body:await r.json()}))));
 eq(results.map(x=>x.status).sort(),[200,409]);eq((await invoice()).invoice.paid,300);
 await assert.rejects(()=>db.prepare('UPDATE ledger_vouchers SET amount=1 WHERE id=?').bind(rid).run(),/LEDGER_HISTORY_LOCKED/);checks++;
 await request('admin','/api/billing/'+invoiceId,'PATCH',{reason:'전표 있는 원본 삭제'},409);
 const report=await request('admin','/api/ledger/report?period='+current);eq(report.rows.find(x=>x.currency==='USD').collected>=100,true);
 const closeBody={requestId:uuid(),period:previous,reportCurrency:'KRW',reason:'월 대사 완료'};
 await request('admin','/api/ledger/close','POST',{...closeBody,period:current},400);await request('staff12-accounting','/api/ledger/close','POST',closeBody,403);await request('admin','/api/ledger/close','POST',closeBody,400);
 for(const from of ['USD','CNY','VND']){const fx={requestId:uuid(),period:previous,fromCurrency:from,toCurrency:'KRW',rate:'1.25',rateDate:previous+'-01',source:'테스트 계약 환율표',reason:'시험용 명시 환산'};await request('admin','/api/ledger/fx','POST',fx);await request('admin','/api/ledger/fx','POST',fx);await request('admin','/api/ledger/fx','POST',{...fx,requestId:uuid()},409);}
 const payment=uuid();await request(who,'/api/billing/'+second+'/payments','POST',{requestId:payment,amount:1,method:'bank',reference:'PENDING-CLOSE15',memo:''});await request('admin','/api/ledger/close','POST',closeBody,409);await request('admin','/api/billing/'+second+'/payments','PATCH',{paymentId:payment,approve:true});
 await request('admin','/api/ledger/close','POST',closeBody);await request('admin','/api/ledger/close','POST',closeBody);
 const closed=await request('admin','/api/ledger/report?period='+previous);eq(!!closed.closed,true);eq(closed.rates.length,3);const snapshot=closed.closed.snapshot;
 await request('admin','/api/ledger','POST',{...make('adjustment','receivable',1),period:previous},409);
 await request('admin','/api/billing','POST',await invoiceBody(1),409);
 const openVoucher=make('adjustment','receivable',1);await request('admin','/api/ledger','POST',openVoucher);
 const backdate=await settle(openVoucher.requestId,1);await request('admin','/api/ledger/'+openVoucher.requestId,'POST',{...backdate,businessDate:previous+'-02'},409);eq((await detail(openVoucher.requestId)).voucher.settled,0);
 await request('admin','/api/billing/'+second+'/payments','POST',{requestId:uuid(),amount:1,method:'bank',reference:'AFTER-CLOSE15',memo:''});eq((await request('admin','/api/ledger/report?period='+previous)).closed.snapshot,snapshot);
 await assert.rejects(()=>db.prepare('UPDATE ledger_closes SET snapshot=\'{}\' WHERE period=?').bind(previous).run(),/LEDGER_HISTORY_LOCKED/);checks++;
 return checks;
}
