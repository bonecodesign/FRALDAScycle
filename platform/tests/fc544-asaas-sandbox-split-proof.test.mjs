import test from 'node:test';
import assert from 'node:assert/strict';
import {runSplitProof} from '../tools/fc544-asaas-sandbox-split-proof.mjs';
const ref='fraldacycle-fc544-synthetic-split-v1';
const customer={id:'cus_fixture',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const seller={email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wallet_fixture'};
const payment={id:'pay_fixture',customer:customer.id,externalReference:ref,billingType:'PIX',value:100,netValue:99.01,status:'PENDING',split:[{id:'split_fixture',walletId:seller.walletId,fixedValue:91.01,status:'PENDING'}]};
const first={create:true,runNumber:'2',runAttempt:'1'};
function fixture({customers=[customer],accounts=[seller],prior=[],detail=payment,incomplete=false,timeout=false}={}){
 const calls=[];const response=v=>new Response(JSON.stringify(v));const inventory=data=>response({data,hasMore:incomplete});
 return {calls,fetchImpl:async(url,init)=>{
 const u=new URL(url);assert.equal(u.origin,'https://api-sandbox.asaas.com');const path=u.pathname.slice(3);calls.push({path,method:init.method,body:init.body&&JSON.parse(init.body)});
 if(path==='/customers')return inventory(customers);
 if(path==='/accounts')return inventory(accounts);
 if(path==='/payments'&&init.method==='GET')return inventory(prior);
 if(path==='/payments'&&init.method==='POST'){if(timeout)throw Error('timeout');return response(payment)}
 if(path==='/lean/payments/pay_fixture')return response(detail);
 throw Error('unexpected');
 }};
}
const run=(m,opts={})=>runSplitProof({apiKey:'$aact_hmlg_fixture',fetchImpl:m.fetchImpl,now:new Date('2026-12-06T00:00:00Z'),...opts});
test('creates one exact pending split with no confirmation',async()=>{const m=fixture();const p=await run(m,first);assert.equal(p.ok,true);assert.equal(p.created,true);assert.equal(p.platformResidualCents,800);assert.equal(p.paymentConfirmationAllowed,false);assert.equal(p.financialTransitionAllowed,false);assert.deepEqual(m.calls.filter(x=>x.method==='POST').map(x=>x.body),[{customer:customer.id,billingType:'PIX',value:100,dueDate:'2026-12-13',description:'FraldaCycle FC544 split ficticio exclusivo Sandbox',externalReference:ref,postalService:false,split:[{walletId:seller.walletId,fixedValue:91.01}]}]);});
test('non-sandbox key, later runs and attempts block before network',async()=>{for(const o of [{apiKey:'production'},{runNumber:'1'},{runNumber:'3'},{runAttempt:'2'}]){const m=fixture();assert.equal((await run(m,{...first,...o})).ok,false);assert.equal(m.calls.length,0)}});
test('read mode never creates; existing reference only reads',async()=>{const a=fixture();assert.equal((await run(a)).code,'payment_not_found_readonly');assert.ok(a.calls.every(x=>x.method==='GET'));const b=fixture({prior:[payment]});assert.equal((await run(b,first)).created,false);assert.ok(b.calls.every(x=>x.method==='GET'));});
test('ambiguous identities and inventory fail before POST',async()=>{for(const opts of [{customers:[]},{customers:[{...customer,notificationDisabled:false}]},{accounts:[]},{accounts:[seller,seller]},{accounts:[seller,{...seller,email:'other@example.com'}]},{incomplete:true},{prior:[payment,payment]},{prior:[{...payment,externalReference:'other'}]}]){const m=fixture(opts);assert.equal((await run(m,first)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
test('uncertain POST is never retried',async()=>{const m=fixture({timeout:true});const p=await run(m,first);assert.equal(p.code,'request_outcome_unknown');assert.equal(p.postAttempted,true);assert.equal(m.calls.filter(x=>x.method==='POST').length,1)});
test('fee deviation, paid or nonpending split are not success',async()=>{for(const detail of [{...payment,netValue:98.99},{...payment,status:'RECEIVED'},{...payment,split:[{...payment.split[0],status:'DONE'}]}]){const m=fixture({prior:[payment],detail});const p=await run(m);assert.equal(p.ok,false);assert.equal(p.paymentConfirmationAllowed,false)}});
test('wrong split amount, wallet, percentage or reference fails',async()=>{for(const detail of [{...payment,split:[]},{...payment,split:[{...payment.split[0],walletId:'wrong'}]},{...payment,split:[{...payment.split[0],fixedValue:90}]},{...payment,split:[{...payment.split[0],percentualValue:8}]},{...payment,externalReference:'other'}]){const m=fixture({prior:[payment],detail});assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
