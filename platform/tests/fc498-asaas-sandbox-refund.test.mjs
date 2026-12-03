import assert from 'node:assert/strict';
import test from 'node:test';
import {runSandboxRefund} from '../tools/asaas-sandbox-refund.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const reason='FraldaCycle FC498 estorno integral ficticio';
const customer={id:'cus_test',externalReference:'fraldacycle-fc492-synthetic-customer-v1',name:'FraldaCycle Cliente Teste',notificationDisabled:true};
const original={id:'pay_test',customer:customer.id,externalReference:'fraldacycle-fc492-synthetic-pix-v1',billingType:'PIX',value:20,status:'RECEIVED',refunds:null};
const pending={...original,status:'REFUND_IN_PROGRESS',refunds:[{value:20,description:reason,status:'PENDING'}]};
const done={...original,status:'REFUNDED',refunds:[{value:20,description:reason,status:'DONE'}]};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status});
function fixture({initial=original,duplicate=false,timeout=false,immediate=false,notDone=false,rejected=false}={}){
  let p=structuredClone(initial);
  const writes=[],calls=[];
  return {writes,calls,fetchImpl:async(url,o)=>{
    assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));assert.equal(o.redirect,'error');assert.equal(o.headers.access_token,key);
    const u=new URL(url),path=u.pathname.replace('/v3','');calls.push([o.method,path]);
    if(path==='/myAccount/status/')return reply({general:'APPROVED'});
    if(o.method==='GET'){
      if(path==='/customers'){assert.equal(u.searchParams.get('externalReference'),customer.externalReference);return reply({data:[customer],hasMore:false});}
      if(path==='/payments'){assert.equal(u.searchParams.get('externalReference'),original.externalReference);return reply({data:duplicate?[p,p]:[p],hasMore:false});}
      if(path==='/payments/pay_test')return reply(p);
    }
    writes.push(path);
    if(path==='/payments/pay_test/refund'&&o.method==='POST'){
      assert.deepEqual(JSON.parse(o.body),{value:20,description:reason});
      if(timeout)throw Error(key);
      if(rejected)return reply({errors:[{description:key}]},400);
      p=structuredClone(immediate?done:pending);return reply(p);
    }
    if(path==='/sandbox/payment/pay_test/refund/confirm'&&o.method==='POST'){assert.equal(o.body,undefined);if(!notDone)p=structuredClone(done);return reply(p);}
    throw Error('unexpected request');
  }};
}
const execute=(m,opts={})=>runSandboxRefund({apiKey:key,fetchImpl:m.fetchImpl,allowRefund:true,...opts});
test('FC498 original Pix is refunded and exact DONE amount reconciled without local transition',async()=>{
  const m=fixture();assert.deepEqual(await execute(m),{ok:true,stage:'reconciliation',code:'sandbox_pix_refund_reconciled',amountCents:2000,refundedCents:2000,providerStatus:'REFUNDED',refundStatus:'DONE',financialTransitionAllowed:false});
  assert.deepEqual(m.writes,['/payments/pay_test/refund','/sandbox/payment/pay_test/refund/confirm']);
});
test('FC498 immediate completed refund needs no simulation',async()=>{const m=fixture({immediate:true});assert.equal((await execute(m)).ok,true);assert.deepEqual(m.writes,['/payments/pay_test/refund']);});
test('FC498 completed replay is read-only even when write authorized',async()=>{const m=fixture({initial:done});assert.equal((await execute(m)).ok,true);assert.deepEqual(m.writes,[]);});
test('FC498 existing exact pending refund confirms without a second request',async()=>{const m=fixture({initial:pending});assert.equal((await execute(m)).ok,true);assert.deepEqual(m.writes,['/sandbox/payment/pay_test/refund/confirm']);});
test('FC498 readonly never initiates or confirms a refund',async()=>{for(const initial of [original,pending]){const m=fixture({initial});assert.equal((await execute(m,{allowRefund:false})).ok,false);assert.deepEqual(m.writes,[]);}});
test('FC498 production key rejected before network',async()=>{const m=fixture();assert.equal((await execute(m,{apiKey:'$aact_prod_FAKE'})).ok,false);assert.deepEqual(m.calls,[]);});
test('FC498 duplicate reference, wrong customer, value, type or split blocks all writes',async()=>{
  for(const opts of [{duplicate:true},...([{customer:'cus_other'},{value:21},{billingType:'BOLETO'},{split:[{id:'split_test'}]},{deleted:true}].map(x=>({initial:{...original,...x}})))]){const m=fixture(opts);assert.equal((await execute(m)).ok,false);assert.deepEqual(m.writes,[]);}
});
test('FC498 partial, cancelled, foreign or multiple refund history is blocked',async()=>{
  for(const refunds of [[{value:10,description:reason,status:'DONE'}],[{value:20,description:reason,status:'CANCELLED'}],[{value:20,description:'other',status:'PENDING'}],[...done.refunds,...done.refunds]]){const m=fixture({initial:{...original,refunds}});assert.equal((await execute(m)).code,'unexpected_refund_history');assert.deepEqual(m.writes,[]);}
});
test('FC498 timeout or provider rejection never retries and never prints secret',async()=>{
  for(const opts of [{timeout:true},{rejected:true}]){const m=fixture(opts);const r=await execute(m);assert.equal(r.ok,false);assert.equal(m.writes.length,1);assert.ok(!JSON.stringify(r).includes(key));}
});
test('FC498 pending or inconsistent DONE status never counts as success',async()=>{
  const m=fixture({notDone:true});assert.equal((await execute(m)).code,'refund_not_completed');
  const n=fixture({initial:{...done,status:'RECEIVED'}});assert.equal((await execute(n)).code,'refund_not_completed');assert.deepEqual(n.writes,[]);
});
