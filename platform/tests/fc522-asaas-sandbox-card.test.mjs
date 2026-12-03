import assert from 'node:assert/strict';
import test from 'node:test';
import {runSandboxTokenizedCard} from '../tools/asaas-sandbox-card.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE',token='synthetic_fixture_token_123';
const c={id:'cus_fixture',name:'FraldaCycle Cliente Teste',cpfCnpj:'99991111140',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const p={id:'pay_fixture',customer:c.id,billingType:'CREDIT_CARD',value:20,status:'CONFIRMED',externalReference:'fraldacycle-fc522-synthetic-card-v1',description:'FraldaCycle FC522 cartao ficticio exclusivo Sandbox'};
const now=new Date('2026-12-03T12:00:00Z');
function fixture({customer=c,payment=null,readback=p,owner={personType:'JURIDICA',email:'owner@example.test',mobilePhone:'31999999999'},tokenResponse={creditCardToken:token},duplicate=false,timeout=false,deny=false}={}){
 const calls=[];let lists=0;
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status});
 return {calls,fetchImpl:async(url,o)=>{
  assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));assert.equal(o.redirect,'error');assert.equal(o.headers.access_token,key);
  const u=new URL(url),path=u.pathname.replace('/v3',''),body=o.body?JSON.parse(o.body):undefined;calls.push({method:o.method,path,body});
  if(path==='/myAccount/status/')return reply({general:'APPROVED'});
  if(path==='/customers'){assert.equal(u.searchParams.get('externalReference'),c.externalReference);return reply({data:customer?[customer]:[],hasMore:false});}
  if(path==='/payments'&&o.method==='GET'){assert.equal(u.searchParams.get('externalReference'),p.externalReference);lists++;return reply({data:payment?[payment]:duplicate&&lists>1?[p]:[],hasMore:false});}
  if(path==='/myAccount/commercialInfo/')return reply(owner);
  if(path==='/creditCard/tokenizeCreditCard'){assert.equal(o.method,'POST');assert.equal(body.customer,c.id);assert.equal(body.creditCard.number,'4444444444444444');assert.equal(body.creditCardHolderInfo.email,owner.email);assert.equal(body.remoteIp,'203.0.113.10');return reply(tokenResponse);}
  if(path==='/payments/'&&o.method==='POST'){assert.equal(body.creditCardToken,token);assert.equal(body.creditCard,undefined);assert.equal(body.creditCardHolderInfo,undefined);assert.equal(body.customer,c.id);assert.equal(body.value,20);assert.equal(body.externalReference,p.externalReference);assert.equal(body.postalService,false);assert.equal(body.remoteIp,'203.0.113.10');if(timeout)throw Error(key);return deny?reply({description:token},400):reply(p);}
  if(path==='/payments/pay_fixture')return reply(readback);
  throw Error('unexpected');
 }};
}
const go=(m,allowCreate=true,apiKey=key)=>runSandboxTokenizedCard({apiKey,fetchImpl:m.fetchImpl,allowCreate,now});
test('FC522 only official test card is tokenized and one exact token-only charge reconciles',async()=>{
 const m=fixture(),r=await go(m);assert.deepEqual(r,{ok:true,stage:'reconciliation',code:'sandbox_card_payment_reconciled',amountCents:2000,providerStatus:'CONFIRMED',tokenizedInRun:true,financialTransitionAllowed:false});assert.deepEqual(m.calls.filter(x=>x.method==='POST').map(x=>x.path),['/creditCard/tokenizeCreditCard','/payments/']);assert.doesNotMatch(JSON.stringify(r),/synthetic_fixture_token|owner@example|99991111140|4444444444444444|SYNTHETIC_FIXTURE/);
});
test('FC522 existing charge is read-only even when create is permitted',async()=>{
 const m=fixture({payment:p}),r=await go(m);assert.equal(r.ok,true);assert.equal(r.tokenizedInRun,false);assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('FC522 missing payment in read-only mode cannot create anything',async()=>{
 const m=fixture(),r=await go(m,false);assert.equal(r.code,'payment_not_found_readonly');assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('FC522 unrelated customer or notification-enabled customer blocks tokenization',async()=>{
 for(const customer of [null,{...c,cpfCnpj:'12345678900'},{...c,notificationDisabled:false},{...c,externalReference:'other'}]){const m=fixture({customer});assert.equal((await go(m)).code,'customer_mismatch');assert.ok(m.calls.every(x=>x.method==='GET'));}
});
test('FC522 absent verified owner contact or malformed token blocks charge',async()=>{
 for(const owner of [null,{personType:'FISICA',email:'owner@example.test',mobilePhone:'31999999999'},{personType:'JURIDICA',email:'invalid',mobilePhone:'31999999999'}]){const m=fixture({owner});assert.equal((await go(m)).code,'owner_contact_unavailable');assert.ok(m.calls.every(x=>x.method==='GET'));}
 for(const tokenResponse of [null,{creditCardToken:key},{creditCardToken:'4444444444444444'},{creditCardToken:'short'}]){const m=fixture({tokenResponse});assert.equal((await go(m)).code,'invalid_card_token');assert.equal(m.calls.filter(x=>x.method==='POST').length,1);}
});
test('FC522 recheck prevents duplicate creation',async()=>{
 const m=fixture({duplicate:true});assert.equal((await go(m)).code,'payment_already_exists');assert.equal(m.calls.filter(x=>x.method==='POST').length,1);
});
test('FC522 timeout and HTTP rejection never retry or expose data',async()=>{
 for(const opt of [{timeout:true},{deny:true}]){const m=fixture(opt),r=await go(m);assert.equal(r.stage,'payment_create');assert.equal(r.code,opt.timeout?'request_outcome_unknown':'http_400');assert.equal(m.calls.filter(x=>x.path==='/payments/').length,1);assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC_FIXTURE|synthetic_fixture_token/);}
});
test('FC522 mismatched readback, refund, split and nonpaid states cannot prove payment',async()=>{
 for(const readback of [{...p,value:19},{...p,customer:'cus_other'},{...p,split:[{}]},{...p,refunds:[{}]},{...p,status:'PENDING'},{...p,status:'REFUNDED'},{...p,subscription:'sub_other'}]){const r=await go(fixture({payment:p,readback}));assert.equal(r.ok,false);assert.equal(r.financialTransitionAllowed,false);}
});
test('FC522 production key cannot contact the provider',async()=>{const m=fixture();assert.equal((await go(m,true,'$aact_prod_FAKE')).code,'sandbox_key_required');assert.deepEqual(m.calls,[]);});
