import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectSandboxRefund} from '../tools/asaas-sandbox-refund-inspection.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const c={id:'cus_fixture',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const r={status:'DONE',value:20,description:'FraldaCycle FC498 estorno integral ficticio',refundedSplits:[],transactionReceiptUrl:'https://example.invalid/private-receipt'};
const payment={id:'pay_fixture',customer:c.id,externalReference:'fraldacycle-fc492-synthetic-pix-v1',billingType:'PIX',value:20,status:'REFUNDED',refunds:[r]};
function fixture({p=payment,history=p.refunds,historyFailure=false,duplicate=false}={}){
  const calls=[];
  return {calls,fetchImpl:async(url,o)=>{
    calls.push(o.method);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));assert.equal(o.headers.access_token,key);assert.equal(o.body,undefined);
    const path=new URL(url).pathname.replace('/v3','');
    let body,status=200;
    if(path==='/myAccount/status/')body={general:'APPROVED'};
    else if(path==='/customers')body={data:[c],hasMore:false};
    else if(path==='/payments')body={data:duplicate?[p,p]:[p],hasMore:false};
    else if(path==='/payments/pay_fixture')body=p;
    else if(path==='/payments/pay_fixture/refunds'){body=history;if(historyFailure)status=503;}
    else throw Error('unexpected');
    return new Response(JSON.stringify(body),{status});
  }};
}
const go=(m,apiKey=key)=>inspectSandboxRefund({apiKey,fetchImpl:m.fetchImpl});
test('FC503 confirms original exact DONE refund from two independent reads and redacts identifiers',async()=>{
 const m=fixture();const q=await go(m);assert.equal(q.ok,true);assert.equal(q.refundedCents,2000);assert.equal(q.requestDescriptionMatched,true);assert.equal(q.financialTransitionAllowed,false);assert.equal(m.calls.length,5);assert.doesNotMatch(JSON.stringify(q),/private-receipt|cus_fixture|pay_fixture|SYNTHETIC_FIXTURE/);
});
test('FC503 missing descriptions prove returned amount only, not attribution',async()=>{
 const item={...r,description:null};const m=fixture({p:{...payment,refunds:[item]},history:{data:[item],hasMore:false,totalCount:1}});const q=await go(m);assert.equal(q.ok,true);assert.equal(q.requestDescriptionMatched,false);
});
test('FC503 pending, cancelled, different description or wrong amount is never success',async()=>{
 for(const patch of [{status:'PENDING'},{status:'CANCELLED'},{description:'private-other-reason'},{value:19},{refundedSplits:[{id:'private-split'}]}]){const item={...r,...patch};const q=await go(fixture({p:{...payment,refunds:[item]}}));assert.equal(q.ok,false);assert.doesNotMatch(JSON.stringify(q),/private-other-reason|private-split/);}
});
test('FC503 inconsistent history, incomplete pagination and failed endpoint never prove refund',async()=>{
 for(const opts of [{history:[{...r,status:'PENDING'}]},{history:{data:[r],hasMore:true}},{historyFailure:true},{p:{...payment,refunds:[r,r]}}])assert.equal((await go(fixture(opts))).ok,false);
});
test('FC503 wrong original, duplicate reference or non-refunded payment fails closed',async()=>{
 for(const opts of [{p:{...payment,value:21}},{duplicate:true},{p:{...payment,status:'RECEIVED'}}])assert.equal((await go(fixture(opts))).ok,false);
});
test('FC503 production credential never reaches network',async()=>{const m=fixture();assert.equal((await go(m,'$aact_prod_FAKE')).ok,false);assert.deepEqual(m.calls,[]);});

test('FC507 diagnostic candidate is not a documented terminal refund state',async()=>{
 const item={...r,status:'AWAITING_CRITICAL_ACTION_AUTHORIZATION'};
 const m=fixture({p:{...payment,status:'RECEIVED',refunds:[item]}});
 const q=await go(m);
 assert.equal(q.ok,false);assert.equal(q.consistent,true);assert.equal(q.rawStatusAgreement,true);
 assert.deepEqual(q.history.items[0].statusDiagnostic,{kind:'candidate',label:'AWAITING_CRITICAL_ACTION_AUTHORIZATION'});
 assert.equal(q.history.items[0].status,'UNKNOWN');assert.equal(q.financialTransitionAllowed,false);
 assert.ok(m.calls.every(v=>v==='GET'));
});
test('FC507 noncanonical DONE is diagnostic only, never financial proof',async()=>{
 const item={...r,status:' done '};
 const q=await go(fixture({p:{...payment,refunds:[item]}}));
 assert.equal(q.ok,false);
 assert.deepEqual(q.history.items[0].statusDiagnostic,{kind:'noncanonical_candidate',label:'DONE'});
});
test('FC507 unknown strings never leak and unequal raw statuses cannot appear consistent',async()=>{
 const a={...r,status:'SECRET_FIXTURE_ALPHA'},b={...r,status:'SECRET_FIXTURE_BETA'};
 const q=await go(fixture({p:{...payment,refunds:[a]},history:[b]}));
 assert.equal(q.ok,false);assert.equal(q.rawStatusAgreement,false);assert.equal(q.consistent,false);
 assert.deepEqual(q.history.items[0].statusDiagnostic,{kind:'unrecognized_string',enumLike:true});
 assert.doesNotMatch(JSON.stringify(q),/SECRET_FIXTURE|private-receipt/);
});
test('FC507 absent, null and non-string statuses cannot prove a refund or leak contents',async()=>{
 for(const [value,kind] of [[undefined,'missing'],[null,'null'],[{'private':'LEAK_FIXTURE'},'non_string'],[123,'non_string']]){
  const item={...r,status:value};const q=await go(fixture({p:{...payment,refunds:[item]}}));
  assert.equal(q.ok,false);assert.equal(q.history.items[0].statusDiagnostic.kind,kind);
  assert.doesNotMatch(JSON.stringify(q),/LEAK_FIXTURE/);
 }
});
