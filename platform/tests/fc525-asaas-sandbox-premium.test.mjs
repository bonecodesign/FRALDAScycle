import assert from 'node:assert/strict';
import test from 'node:test';
import {runSandboxPremium} from '../tools/asaas-sandbox-premium.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE',token='synthetic_fixture_token_123';
const c={id:'cus_fixture',name:'FraldaCycle Cliente Teste',cpfCnpj:'99991111140',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const sub={id:'sub_fixture',customer:c.id,billingType:'CREDIT_CARD',value:14.9,cycle:'MONTHLY',maxPayments:1,deleted:false,externalReference:'fraldacycle-fc525-synthetic-premium-v1',description:'FraldaCycle FC525 Premium ficticio exclusivo Sandbox'};
const pay={id:'pay_fixture',customer:c.id,subscription:sub.id,billingType:'CREDIT_CARD',value:14.9,status:'CONFIRMED'};
const now=new Date('2026-12-04T01:00:00Z');
function fixture({existing=null,customer=c,payment=pay,afterPayment=payment,beforeReadback=payment,created=sub,denyCancel=false,timeout=false,duplicate=false}={}){
 let s=existing,lists=0;const calls=[];
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status});
 return {calls,fetchImpl:async(url,o)=>{
  assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));assert.equal(o.redirect,'error');assert.equal(o.headers.access_token,key);
  const u=new URL(url),path=u.pathname.replace('/v3',''),body=o.body?JSON.parse(o.body):undefined;calls.push({method:o.method,path,body});
  if(path==='/myAccount/status/')return reply({general:'APPROVED'});
  if(path==='/customers')return reply({data:[customer],hasMore:false});
  if(path==='/subscriptions'&&o.method==='GET'){assert.equal(u.searchParams.get('externalReference'),sub.externalReference);assert.equal(u.searchParams.get('includeDeleted'),'true');lists++;return reply({data:s?[s]:duplicate&&lists>1?[sub]:[],hasMore:false});}
  if(path==='/myAccount/commercialInfo/')return reply({personType:'JURIDICA',email:'owner@example.test',mobilePhone:'31999999999'});
  if(path==='/creditCard/tokenizeCreditCard'){assert.equal(o.method,'POST');assert.equal(body.creditCard.number,'4444444444444444');return reply({creditCardToken:token});}
  if(path==='/subscriptions/'&&o.method==='POST'){assert.equal(body.creditCardToken,token);assert.equal(body.creditCard,undefined);assert.equal(body.maxPayments,1);assert.equal(body.cycle,'MONTHLY');assert.equal(body.value,14.9);assert.equal(body.customer,c.id);assert.equal(body.nextDueDate,'2026-12-03');assert.equal(body.externalReference,sub.externalReference);if(timeout)throw Error(key);s=created;return reply(s);}
  if(path==='/payments'){assert.equal(u.searchParams.get('subscription'),sub.id);const p=s?.deleted?afterPayment:payment;return reply({data:p?[p]:[],hasMore:false});}
  if(path==='/payments/pay_fixture')return reply(s?.deleted?afterPayment:beforeReadback);
  if(path==='/subscriptions/sub_fixture'&&o.method==='DELETE'){if(denyCancel)return reply({secret:key},403);s={...s,deleted:true};return reply({id:sub.id,deleted:true});}
  throw Error('unexpected');
 }};
}
const go=(m,mode='create',apiKey=key)=>runSandboxPremium({apiKey,fetchImpl:m.fetchImpl,mode,now});
test('FC525 monthly capped sandbox subscription pays once and cancellation preserves paid invoice',async()=>{
 const m=fixture(),r=await go(m);assert.equal(r.ok,true);assert.equal(r.subscriptionDeleted,true);assert.equal(r.amountCents,1490);assert.equal(r.benefitsActivated,false);assert.equal(r.financialTransitionAllowed,false);assert.deepEqual(m.calls.filter(x=>x.method!=='GET').map(x=>x.method+' '+x.path),['POST /creditCard/tokenizeCreditCard','POST /subscriptions/','DELETE /subscriptions/sub_fixture']);assert.doesNotMatch(JSON.stringify(r),/synthetic_fixture_token|owner@example|SYNTHETIC_FIXTURE|pay_fixture|sub_fixture/);
});
test('FC525 deleted subscription is never recreated and payment is verified read-only',async()=>{
 const m=fixture({existing:{...sub,deleted:true}});assert.equal((await go(m)).ok,true);assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('FC525 existing active subscription requires explicit cleanup mode',async()=>{
 for(const mode of ['read','create']){const m=fixture({existing:sub});assert.equal((await go(m,mode)).code,'recurrence_not_closed');assert.ok(m.calls.every(x=>x.method==='GET'));}
 const m=fixture({existing:sub});assert.equal((await go(m,'close')).ok,true);assert.deepEqual(m.calls.filter(x=>x.method!=='GET').map(x=>x.method),['DELETE']);
});
test('FC525 missing subscription read or cleanup never creates',async()=>{
 for(const mode of ['read','close']){const m=fixture();assert.equal((await go(m,mode)).code,'subscription_not_found_readonly');assert.ok(m.calls.every(x=>x.method==='GET'));}
});
test('FC525 mismatched subscription or customer prevents mutation',async()=>{
 for(const existing of [{...sub,customer:'cus_other'},{...sub,maxPayments:2},{...sub,value:15},{...sub,description:'other'},{...sub,split:[{}]}]){const m=fixture({existing});assert.equal((await go(m,'close')).code,'subscription_mismatch');assert.ok(m.calls.every(x=>x.method==='GET'));}
 const m=fixture({customer:{...c,notificationDisabled:false}});assert.equal((await go(m)).code,'customer_mismatch');assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('FC525 duplicate detected after tokenization and uncertain create never retries',async()=>{
 const d=fixture({duplicate:true});assert.equal((await go(d)).code,'subscription_already_exists');assert.equal(d.calls.filter(x=>x.method==='POST').length,1);
 const m=fixture({timeout:true});assert.equal((await go(m)).code,'request_outcome_unknown');assert.equal(m.calls.filter(x=>x.path==='/subscriptions/').length,1);
});
test('FC525 no paid first charge cannot prove Premium even if recurrence safely removed',async()=>{
 for(const payment of [null,{...pay,status:'PENDING'}]){const m=fixture({payment,afterPayment:null});const r=await go(m);assert.equal(r.ok,false);assert.equal(r.cancelledInRun,true);assert.equal(r.code,'first_payment_not_confirmed');assert.equal(r.benefitsActivated,false);}
});
test('FC525 wrong invoice cannot be treated as paid or canceled implicitly',async()=>{
 for(const payment of [{...pay,value:15},{...pay,subscription:'sub_other'},{...pay,refunds:[{}]}]){const m=fixture({existing:sub,payment});assert.equal((await go(m,'close')).code,'payment_mismatch');assert.ok(m.calls.every(x=>x.method==='GET'));}
 const m=fixture({existing:sub,beforeReadback:{...pay,id:'pay_other'}});assert.equal((await go(m,'close')).code,'payment_mismatch');assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('FC525 rejected cancellation and lost paid invoice fail closed',async()=>{
 const m=fixture({denyCancel:true});assert.equal((await go(m)).code,'http_403');assert.equal(m.calls.filter(x=>x.method==='DELETE').length,1);
 const r=await go(fixture({afterPayment:null}));assert.equal(r.code,'paid_payment_missing');assert.equal(r.cancelledInRun,true);assert.equal(r.ok,false);
});
test('FC525 production key never reaches network',async()=>{const m=fixture();assert.equal((await go(m,'create','$aact_prod_FAKE')).code,'sandbox_key_required');assert.deepEqual(m.calls,[]);});

test('FC525 late confirmation after cancellation cannot prove preservation',async()=>{
 for(const mode of ['create','close'])for(const payment of [null,{...pay,status:'PENDING'}]){
  const m=fixture({existing:mode==='close'?sub:null,payment,afterPayment:pay});const r=await go(m,mode);
  assert.equal(r.ok,false);assert.equal(r.code,'first_payment_not_confirmed');assert.equal(r.cancelledInRun,true);assert.equal(r.financialTransitionAllowed,false);assert.equal(m.calls.filter(x=>x.method==='DELETE').length,1);
 }
});
test('FC525 read-only historical state is distinct from observed preservation across cancellation',async()=>{
 const read=await go(fixture({existing:{...sub,deleted:true}}),'read');assert.equal(read.ok,true);assert.equal(read.paymentPreservedAcrossCancellation,false);
 const created=await go(fixture());assert.equal(created.ok,true);assert.equal(created.paymentPreservedAcrossCancellation,true);
});
