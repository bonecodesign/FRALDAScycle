import assert from 'node:assert/strict';
import test from 'node:test';
import {runSandboxRefundRecovery} from '../tools/asaas-sandbox-refund-recovery.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const reason='FraldaCycle FC498 estorno integral ficticio';
const customer={id:'cus_test',externalReference:'fraldacycle-fc492-synthetic-customer-v1',name:'FraldaCycle Cliente Teste',notificationDisabled:true};
const original={id:'pay_original',customer:customer.id,externalReference:'fraldacycle-fc492-synthetic-pix-v1',billingType:'PIX',value:20,status:'RECEIVED',refunds:null};
const funding={id:'pay_funding',customer:customer.id,externalReference:'fraldacycle-fc501-synthetic-balance-v1',description:'FraldaCycle FC501 saldo ficticio exclusivo Sandbox',billingType:'PIX',value:100,status:'PENDING',refunds:null};
const done={...original,status:'REFUNDED',refunds:[{value:20,description:reason,status:'DONE'}]};
const reply=(b,status=200)=>new Response(JSON.stringify(b),{status});
function fixture({before=18,after=116,existing=false,duplicate=false,badFunding=false,timeout=false,notReceived=false,changed=false,initial=original}={}){
  let p=structuredClone(initial),f=null,count=0,gets=0;
  const writes=[],calls=[];
  return {writes,calls,fetchImpl:async(url,o)=>{
    assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));assert.equal(o.redirect,'error');assert.equal(o.headers.access_token,key);
    const u=new URL(url),path=u.pathname.replace('/v3','');calls.push([o.method,path]);
    if(o.method==='GET'){
      if(path==='/myAccount/status/')return reply({general:'APPROVED'});
      if(path==='/customers'){assert.equal(u.searchParams.get('externalReference'),customer.externalReference);return reply({data:[customer],hasMore:false});}
      if(path==='/finance/balance')return reply({balance:count++===0?before:after});
      if(path==='/payments'){const ref=u.searchParams.get('externalReference');if(ref===original.externalReference)return reply({data:[p],hasMore:false});assert.equal(ref,funding.externalReference);return reply({data:duplicate?[funding,funding]:existing?[funding]:[],hasMore:false});}
      if(path==='/payments/pay_original'){gets++;return reply(changed&&gets===2?{...p,value:19}:p);}
      if(path==='/payments/pay_funding')return reply(f);
    }
    writes.push(path);
    if(path==='/payments'&&o.method==='POST'){
      const b=JSON.parse(o.body);assert.equal(b.value,100);assert.equal(b.externalReference,funding.externalReference);assert.equal(b.customer,customer.id);assert.equal(b.billingType,'PIX');assert.equal(b.description,funding.description);assert.ok(!Object.hasOwn(b,'split'));
      if(timeout)throw Error(key);
      f={...funding,...(badFunding?{value:99}:{})};return reply(f);
    }
    if(path==='/sandbox/payment/pay_funding/confirm'){f={...f,status:notReceived?'CONFIRMED':'RECEIVED'};return reply(f);}
    if(path==='/payments/pay_original/refund'){assert.deepEqual(JSON.parse(o.body),{value:20,description:reason});p=done;return reply(p);}
    throw Error('unexpected request');
  }};
}
const execute=(m,opts={})=>runSandboxRefundRecovery({apiKey:key,fetchImpl:m.fetchImpl,allowFunding:true,now:new Date('2026-12-02T23:00:00Z'),...opts});
test('FC501 insufficient balance permits exactly one fictional R100 funding then original R20 refund',async()=>{const m=fixture();const r=await execute(m);assert.equal(r.ok,true);assert.equal(r.refundedCents,2000);assert.equal(r.refundStatus,'DONE');assert.equal(r.financialTransitionAllowed,false);assert.deepEqual(r.recovery,{fundingReceivedCents:10000,balanceInitiallySufficient:false,balanceAfterSufficient:true});assert.deepEqual(m.writes,['/payments','/sandbox/payment/pay_funding/confirm','/payments/pay_original/refund']);});
test('FC501 sufficient balance does not justify retry of unexplained HTTP400',async()=>{const m=fixture({before:20});const r=await execute(m);assert.equal(r.code,'balance_sufficient_cause_unresolved');assert.equal(r.recovery.balanceInitiallySufficient,true);assert.deepEqual(m.writes,[]);});
test('FC501 read-only diagnosis performs no write for either balance outcome',async()=>{for(const before of [18,20]){const m=fixture({before});const r=await execute(m,{allowFunding:false});assert.equal(r.code,before<20?'balance_insufficient_readonly':'balance_sufficient_cause_unresolved');assert.deepEqual(m.writes,[]);}});
test('FC501 completed original returns evidence without adding balance',async()=>{const m=fixture({initial:done});assert.equal((await execute(m)).ok,true);assert.deepEqual(m.writes,[]);});
test('FC501 existing funding or duplicate reference blocks new writes',async()=>{for(const opts of [{existing:true},{duplicate:true}]){const m=fixture(opts);assert.equal((await execute(m)).ok,false);assert.deepEqual(m.writes,[]);}});
test('FC501 malformed balance fails closed',async()=>{for(const before of [null,'18',18.001]){const m=fixture({before});assert.equal((await execute(m)).code,'balance_invalid');assert.deepEqual(m.writes,[]);}});
test('FC501 wrong or ambiguous funding creation never confirms or refunds',async()=>{for(const opts of [{badFunding:true},{timeout:true}]){const m=fixture(opts);const r=await execute(m);assert.equal(r.ok,false);assert.deepEqual(m.writes,['/payments']);assert.ok(!JSON.stringify(r).includes(key));}});
test('FC501 confirmed but unavailable funding is not received',async()=>{const m=fixture({notReceived:true});assert.equal((await execute(m)).code,'funding_not_received');assert.deepEqual(m.writes,['/payments','/sandbox/payment/pay_funding/confirm']);});
test('FC501 insufficient balance after funding or original mismatch prevents refund',async()=>{for(const opts of [{after:19},{changed:true}]){const m=fixture(opts);const r=await execute(m);assert.equal(r.ok,false);assert.deepEqual(m.writes,['/payments','/sandbox/payment/pay_funding/confirm']);}});
test('FC501 production key blocked before network',async()=>{const m=fixture();assert.equal((await execute(m,{apiKey:'$aact_prod_FAKE'})).ok,false);assert.deepEqual(m.calls,[]);});
