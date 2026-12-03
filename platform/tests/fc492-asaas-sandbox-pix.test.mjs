import assert from 'node:assert/strict';
import test from 'node:test';
import {runSandboxPix} from '../tools/asaas-sandbox-pix.mjs';

const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const customer={id:'cus_test',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const payment={id:'pay_test',customer:customer.id,billingType:'PIX',externalReference:'fraldacycle-fc492-synthetic-pix-v1',value:20,status:'PENDING'};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
function mock({existing=false,finalStatus='RECEIVED',duplicate=false,mismatch=false,timeout=false,customerMismatch=false}={}){
  let c=existing?customer:null,p=existing?{...payment,status:finalStatus}:null;
  const writes=[],calls=[];
  return {writes,calls,fetchImpl:async(url,opts)=>{
    assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.access_token,key);
    const u=new URL(url),path=u.pathname.replace('/v3','');
    calls.push([opts.method,path]);
    if(path==='/myAccount/status/')return response({general:'APPROVED'});
    if(opts.method==='GET'&&path==='/customers')return response({data:duplicate?[customer,customer]:c?[c]:[],hasMore:false});
    if(opts.method==='GET'&&path==='/payments')return response({data:p?[p]:[],hasMore:false});
    if(opts.method==='GET'&&path==='/payments/pay_test')return response(p);
    writes.push(path);
    if(path==='/customers'){
      const b=JSON.parse(opts.body);
      assert.equal(b.notificationDisabled,true);
      assert.equal(Object.hasOwn(b,'email'),false);
      assert.equal(Object.hasOwn(b,'phone'),false);
      c=customerMismatch?{...customer,notificationDisabled:false}:customer;
      return response(c);
    }
    if(path==='/payments'){
      if(timeout)throw Error(key);
      const b=JSON.parse(opts.body);assert.equal(b.value,20);assert.equal(b.customer,customer.id);assert.equal(b.externalReference,payment.externalReference);assert.equal(b.billingType,'PIX');
      p={...payment,...(mismatch?{value:21}:{})};return response(p);
    }
    if(path==='/sandbox/payment/pay_test/confirm'){p={...p,status:finalStatus};return response(p);}
    throw Error('unexpected request');
  }};
}
test('FC492 full Pix cycle proves exact payment without financial transition',async()=>{
  const m=mock();const r=await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl});
  assert.deepEqual(r,{ok:true,stage:'reconciliation',code:'sandbox_pix_reconciled',amountCents:2000,providerStatus:'RECEIVED',financialTransitionAllowed:false});
  assert.deepEqual(m.writes,['/customers','/payments','/sandbox/payment/pay_test/confirm']);
});
test('FC492 replay reads already paid case without writes',async()=>{
  const m=mock({existing:true});assert.equal((await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl})).ok,true);assert.deepEqual(m.writes,[]);
});
test('FC492 production key rejected before network',async()=>{
  const m=mock();assert.equal((await runSandboxPix({apiKey:'$aact_prod_FAKE',allowCreate:true,fetchImpl:m.fetchImpl})).ok,false);assert.equal(m.calls.length,0);
});
test('FC492 duplicate or unsafe customer blocks payment creation',async()=>{
  for(const opts of [{duplicate:true},{customerMismatch:true}]){const m=mock(opts);assert.equal((await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl})).ok,false);assert.ok(!m.writes.includes('/payments'));}
});
test('FC492 mismatched amount blocks confirmation',async()=>{
  const m=mock({mismatch:true});assert.equal((await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl})).code,'payment_mismatch');assert.ok(!m.writes.includes('/sandbox/payment/pay_test/confirm'));
});
test('FC492 ambiguous timeout does not retry or expose secret',async()=>{
  const m=mock({timeout:true});const r=await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl});assert.equal(r.code,'request_outcome_unknown');assert.equal(m.writes.filter(p=>p==='/payments').length,1);assert.ok(!JSON.stringify(r).includes(key));
});
test('FC492 readonly mode never creates missing records',async()=>{
  const m=mock();assert.equal((await runSandboxPix({apiKey:key,fetchImpl:m.fetchImpl})).code,'customer_not_found_readonly');assert.deepEqual(m.writes,[]);
});
test('FC492 provider pending after simulation is not success',async()=>{
  const m=mock({finalStatus:'PENDING'});assert.equal((await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl})).code,'payment_not_confirmed');
});
test('FC492 confirmed is identified separately from received',async()=>{
  const m=mock({finalStatus:'CONFIRMED'});const r=await runSandboxPix({apiKey:key,allowCreate:true,fetchImpl:m.fetchImpl});assert.equal(r.ok,true);assert.equal(r.providerStatus,'CONFIRMED');assert.equal(r.financialTransitionAllowed,false);
});
