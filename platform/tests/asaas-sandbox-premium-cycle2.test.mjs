import assert from 'node:assert/strict';
import test from 'node:test';
import {runSandboxPremiumCycle2} from '../tools/asaas-sandbox-premium-cycle2.mjs';

const key='$aact_hmlg_SYNTHETIC_FIXTURE',token='synthetic_fixture_token_123';
const customer={id:'cus_fixture',name:'FraldaCycle Cliente Teste',cpfCnpj:'99991111140',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const sub={id:'sub_fixture',customer:customer.id,billingType:'CREDIT_CARD',value:14.9,cycle:'MONTHLY',maxPayments:2,deleted:false,externalReference:'fraldacycle-premium-cycle2-sandbox-v1',description:'FraldaCycle Premium ciclo 2 ficticio exclusivo Sandbox'};
const p1={id:'pay_one',customer:customer.id,subscription:sub.id,billingType:'CREDIT_CARD',value:14.9,status:'CONFIRMED',dueDate:'2026-12-15'};
const p2={id:'pay_two',customer:customer.id,subscription:sub.id,billingType:'CREDIT_CARD',value:14.9,status:'PENDING',dueDate:'2027-01-15'};
const now=new Date('2026-12-15T12:00:00Z');

function fixture({existing=null,second=p2}={}){
 let s=existing,secondState=second;const calls=[];
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status});
 return {calls,fetchImpl:async(url,o)=>{
  const u=new URL(url),path=u.pathname.replace('/v3',''),body=o.body?JSON.parse(o.body):undefined;calls.push({method:o.method,path,body});
  assert.equal(o.headers.access_token,key);
  if(path==='/myAccount/status/')return reply({general:'APPROVED'});
  if(path==='/customers')return reply({data:[customer],hasMore:false});
  if(path==='/subscriptions'&&o.method==='GET')return reply({data:s?[s]:[],hasMore:false});
  if(path==='/myAccount/commercialInfo/')return reply({personType:'JURIDICA',email:'owner@example.test',mobilePhone:'31999999999'});
  if(path==='/creditCard/tokenizeCreditCard')return reply({creditCardToken:token});
  if(path==='/subscriptions/'&&o.method==='POST'){assert.equal(body.maxPayments,2);assert.equal(body.nextDueDate,'2026-12-15');s=sub;return reply(s);}
  if(path==='/payments'&&o.method==='GET')return reply({data:[p1,secondState],hasMore:false});
  if(path==='/payments/pay_one')return reply(p1);
  if(path==='/payments/pay_two'&&o.method==='GET')return reply(secondState);
  if(path==='/payments/pay_two/payWithCreditCard'){assert.deepEqual(body,{creditCardToken:token});secondState={...secondState,status:'CONFIRMED'};return reply(secondState);}
  if(path==='/subscriptions/sub_fixture'&&o.method==='DELETE'){s={...s,deleted:true};return reply({id:s.id,deleted:true});}
  throw Error('unexpected '+o.method+' '+path);
 }};
}

test('two-cycle Sandbox scenario proves two distinct paid invoices and closes recurrence',async()=>{
 const m=fixture(),r=await runSandboxPremiumCycle2({apiKey:key,fetchImpl:m.fetchImpl,mode:'create',now});
 assert.equal(r.ok,true);assert.equal(r.paymentCount,2);assert.equal(r.maxPayments,2);assert.equal(r.manualSecondPayment,true);assert.equal(r.automaticSecondDebitProven,false);assert.equal(r.subscriptionDeleted,true);
 assert.deepEqual(m.calls.filter(x=>x.method!=='GET').map(x=>x.method+' '+x.path),['POST /creditCard/tokenizeCreditCard','POST /subscriptions/','POST /payments/pay_two/payWithCreditCard','DELETE /subscriptions/sub_fixture']);
 assert.doesNotMatch(JSON.stringify(r),/fixture|token|owner@example/);
});

test('read mode never mutates and requires both invoices already paid',async()=>{
 const m=fixture({existing:{...sub,deleted:true},second:{...p2,status:'CONFIRMED'}});
 const r=await runSandboxPremiumCycle2({apiKey:key,fetchImpl:m.fetchImpl,mode:'read',now});
 assert.equal(r.ok,true);assert.equal(r.manualSecondPayment,false);assert.ok(m.calls.every(x=>x.method==='GET'));
});

test('existing active scenario resumes without duplicate subscription and closes after paying only the pending second invoice',async()=>{
 const m=fixture({existing:sub});
 const r=await runSandboxPremiumCycle2({apiKey:key,fetchImpl:m.fetchImpl,mode:'create',now});
 assert.equal(r.ok,true);assert.equal(r.createdInRun,false);assert.equal(r.manualSecondPayment,true);assert.equal(r.cancelledInRun,true);
 assert.equal(m.calls.filter(x=>x.path==='/subscriptions/').length,0);
 assert.deepEqual(m.calls.filter(x=>x.method!=='GET').map(x=>x.method+' '+x.path),['POST /creditCard/tokenizeCreditCard','POST /payments/pay_two/payWithCreditCard','DELETE /subscriptions/sub_fixture']);
});

test('read mode refuses to pay or cancel an active pending second invoice',async()=>{
 const m=fixture({existing:sub});
 const r=await runSandboxPremiumCycle2({apiKey:key,fetchImpl:m.fetchImpl,mode:'read',now});
 assert.equal(r.code,'second_payment_not_confirmed');assert.ok(m.calls.every(x=>x.method==='GET'));
});

test('production key never reaches network',async()=>{
 const m=fixture(),r=await runSandboxPremiumCycle2({apiKey:'$aact_prod_FAKE',fetchImpl:m.fetchImpl,mode:'create',now});
 assert.equal(r.code,'sandbox_key_required');assert.deepEqual(m.calls,[]);
});
