import test from 'node:test';
import assert from 'node:assert/strict';
import {runSplitProof} from '../tools/fc544-asaas-sandbox-split-proof.mjs';
const ref='fraldacycle-fc544-synthetic-split-v1';
const customer={id:'cus_fixture',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const seller={email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wallet_fixture'};
const payment={id:'pay_fixture',customer:customer.id,externalReference:ref,billingType:'PIX',value:100,netValue:99.01,status:'PENDING',split:[{id:'split_fixture',walletId:seller.walletId,fixedValue:91.01,status:'PENDING'}]};
const first={create:true,runNumber:'2',runAttempt:'1'};
function fixture({customers=[customer],accounts=[seller],prior=[payment],detail=payment,lean=detail,incomplete=false,timeout=false}={}){
 const calls=[];const response=v=>new Response(JSON.stringify(v));const inventory=data=>response({data,hasMore:incomplete});
 return {calls,fetchImpl:async(url,init)=>{
 const u=new URL(url);assert.equal(u.origin,'https://api-sandbox.asaas.com');const path=u.pathname.slice(3);calls.push({path,method:init.method,body:init.body&&JSON.parse(init.body)});
 if(path==='/customers')return inventory(customers);
 if(path==='/accounts')return inventory(accounts);
 if(path==='/payments'&&init.method==='GET')return inventory(prior);
 if(path==='/payments'&&init.method==='POST'){if(timeout)throw Error('timeout');return response(payment)}
 if(path==='/payments/pay_fixture')return response(detail);
 if(path==='/lean/payments/pay_fixture')return response(lean);
 throw Error('unexpected');
 }};
}
const run=(m,opts={})=>runSplitProof({apiKey:'$aact_hmlg_fixture',fetchImpl:m.fetchImpl,now:new Date('2026-12-06T00:00:00Z'),...opts});
test('existing exact split is read-only and does not confirm',async()=>{const m=fixture();const p=await run(m);assert.equal(p.ok,true);assert.equal(p.created,false);assert.equal(p.platformResidualCents,800);assert.equal(p.paymentConfirmationAllowed,false);assert.ok(m.calls.every(x=>x.method==='GET'));});
test('all creation modes and non-sandbox key fail before network',async()=>{for(const opts of [first,{...first,runNumber:'3'},{...first,runAttempt:'2'},{apiKey:'production'}]){const m=fixture();assert.equal((await run(m,opts)).ok,false);assert.equal(m.calls.length,0)}});
test('missing or ambiguous reference fails without writing',async()=>{for(const prior of [[],[payment,payment],[{...payment,externalReference:'other'}]]){const m=fixture({prior});assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
test('identity and inventory checks preserved',async()=>{for(const opts of [{customers:[]},{accounts:[]},{accounts:[seller,seller]},{incomplete:true}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
test('lean may omit full identity but must match ID and split',async()=>{const m=fixture({lean:{id:payment.id,split:payment.split}});assert.equal((await run(m)).ok,true);const n=fixture({lean:{id:'pay_wrong',split:payment.split}});assert.equal((await run(n)).observed.leanId,false);});
test('full readback mismatch reports booleans without raw IDs',async()=>{const m=fixture({detail:{...payment,customer:'cus_wrong'}});const p=await run(m);assert.equal(p.code,'payment_mismatch');assert.equal(p.observed.customer,false);assert.equal(JSON.stringify(p).includes('cus_wrong'),false);});
test('split and fee mismatch fails closed',async()=>{for(const opts of [{detail:{...payment,netValue:98.99}},{lean:{id:payment.id,split:[]}},{lean:{id:payment.id,split:[{...payment.split[0],walletId:'wrong'}]}}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
