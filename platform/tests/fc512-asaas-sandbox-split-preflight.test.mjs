import assert from 'node:assert/strict';
import test from 'node:test';
import {previewGrossCommission,inspectSandboxSplit} from '../tools/asaas-sandbox-split-preflight.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const customer={id:'cus_fixture',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const funding={id:'pay_fixture',customer:customer.id,externalReference:'fraldacycle-fc501-synthetic-balance-v1',description:'FraldaCycle FC501 saldo ficticio exclusivo Sandbox',billingType:'PIX',status:'RECEIVED',value:100,netValue:98.01,refunds:null};
const reply=(b,status=200)=>new Response(JSON.stringify(b),{status});
function fixture({p=funding,accounts={data:[],hasMore:false},accountsDenied=false,duplicate=false}={}){
  const calls=[];
  return {calls,fetchImpl:async(url,o)=>{
    assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.body,undefined);assert.equal(o.headers.access_token,key);assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));
    const u=new URL(url),path=u.pathname.replace('/v3','');calls.push(path);
    if(path==='/myAccount/status/')return reply({general:'APPROVED'});
    if(path==='/customers'){assert.equal(u.searchParams.get('externalReference'),customer.externalReference);return reply({data:[customer],hasMore:false});}
    if(path==='/payments'){assert.equal(u.searchParams.get('externalReference'),funding.externalReference);return reply({data:duplicate?[p,p]:[p],hasMore:false});}
    if(path==='/payments/pay_fixture')return reply(p);
    if(path==='/accounts'){assert.equal(u.searchParams.get('limit'),'2');return accountsDenied?reply({private:key},403):reply(accounts);}
    throw Error('unexpected');
  }};
}
const go=(m,apiKey=key)=>inspectSandboxSplit({apiKey,fetchImpl:m.fetchImpl});
test('FC512 preserves 8 percent gross and charges processing against seller, not platform',()=>{
  const v=previewGrossCommission({grossCents:10000,netCents:9801});
  assert.deepEqual(v,{grossCents:10000,netCents:9801,processingCents:199,platformGrossCommissionCents:800,platformNetPercentCommissionCents:784,netPercentShortfallCents:16,sellerNetCents:9001,commissionFunded:true,splitAllowed:false,payoutAllowed:false});
  assert.equal(v.sellerNetCents+v.platformGrossCommissionCents+v.processingCents,v.grossCents);
});
test('FC512 rounding is exact at cent boundaries and preserves conservation',()=>{
 for(let gross=1;gross<=1000;gross++){
   const net=gross-Math.floor(gross/10);const v=previewGrossCommission({grossCents:gross,netCents:net});
   assert.equal(v.platformGrossCommissionCents,Math.floor((gross*8+50)/100));
   assert.equal(v.sellerNetCents+v.platformGrossCommissionCents+v.processingCents,gross);
 }
});
test('FC512 missing fee, negative values, invalid cents and net above gross are rejected',()=>{
 for(const netCents of [null,undefined,NaN,1.1,-1,10001,'9801'])assert.throws(()=>previewGrossCommission({grossCents:10000,netCents}),/invalid_sale_amount/);
 const v=previewGrossCommission({grossCents:10000,netCents:100});assert.equal(v.sellerNetCents,null);assert.equal(v.commissionFunded,false);assert.equal(v.splitAllowed,false);
});
test('FC512 reuses existing fictitious R100 payment via GET only, with no financial transition',async()=>{
 const m=fixture(),r=await go(m);assert.equal(r.ok,true);assert.equal(r.preview.processingCents,199);assert.equal(r.subaccountInventory,'none');assert.equal(r.splitEnabled,'not_verified');assert.equal(r.recipientAuthorized,false);assert.equal(r.financialTransitionAllowed,false);assert.equal(m.calls.length,5);
});
test('FC512 account list is only inventory, never recipient selection or disclosure',async()=>{
 const m=fixture({accounts:{data:[{id:'private_account',walletId:'private_wallet',email:'private_email'}],hasMore:false}});const r=await go(m);assert.equal(r.subaccountInventory,'exists_unverified');assert.equal(r.recipientAuthorized,false);assert.doesNotMatch(JSON.stringify(r),/private_account|private_wallet|private_email|pay_fixture|cus_fixture|SYNTHETIC_FIXTURE/);
});
test('FC512 denied or malformed account inventory remains unknown, not empty',async()=>{
 for(const opt of [{accountsDenied:true},{accounts:{data:[],hasMore:true}},{accounts:{data:[]}}])assert.equal((await go(fixture(opt))).subaccountInventory,'unavailable');
});
test('FC512 missing netValue cannot silently become zero processing fee',async()=>{
 for(const netValue of [null,undefined,'98.01',98.011,101])assert.equal((await go(fixture({p:{...funding,netValue}}))).ok,false);
});
test('FC512 wrong customer, duplicate, refunded or unrelated payment is blocked',async()=>{
 for(const opt of [{duplicate:true},...([{customer:'cus_other'},{value:99},{status:'CONFIRMED'},{refunds:[{value:1}]},{split:[{id:'private'}]},{description:'other'}].map(x=>({p:{...funding,...x}})))])assert.equal((await go(fixture(opt))).ok,false);
});
test('FC512 production credential never reaches network',async()=>{const m=fixture();assert.equal((await go(m,'$aact_prod_FAKE')).ok,false);assert.deepEqual(m.calls,[]);});

import {inspectSandboxEscrow} from '../tools/asaas-sandbox-split-preflight.mjs';
const syntheticSeller={id:'account_fixture',walletId:'wallet_fixture',email:'fraldacycle.fc530.seller.r2@example.com'};
function escrowFixture({accounts=[syntheticSeller],more=false,config={enabled:true,daysToExpire:10,isFeePayer:false},status=200}={}){
  const calls=[];
  return {calls,fetchImpl:async(url,o)=>{
    const u=new URL(url);assert.equal(u.origin,'https://api-sandbox.asaas.com');assert.equal(o.method,'GET');assert.equal(o.body,undefined);assert.equal(o.redirect,'error');calls.push(u.pathname);
    if(u.pathname==='/v3/myAccount/status/')return reply({general:'APPROVED'});
    if(u.pathname==='/v3/accounts')return reply({data:accounts,hasMore:more});
    if(u.pathname==='/v3/accounts/account_fixture/escrow')return reply(config,status);
    throw Error('unexpected');
  }};
}
const escrowGo=(m,apiKey=key)=>inspectSandboxEscrow({apiKey,fetchImpl:m.fetchImpl});
test('FC530 escrow preflight reads only the existing synthetic seller configuration',async()=>{const m=escrowFixture();const r=await escrowGo(m);assert.equal(r.ok,true);assert.equal(r.enabled,true);assert.equal(r.daysToExpire,10);assert.equal(r.feePayer,'parent');assert.equal(r.configurationChanged,false);assert.equal(r.guaranteeProven,false);assert.equal(r.payoutAllowed,false);assert.equal(m.calls.length,3);assert.doesNotMatch(JSON.stringify(r),/account_fixture|wallet_fixture|example.com|SYNTHETIC_FIXTURE/)});
test('FC530 disabled escrow is an observation, not a guarantee',async()=>{const r=await escrowGo(escrowFixture({config:{enabled:false}}));assert.equal(r.ok,true);assert.equal(r.enabled,false);assert.equal(r.feePayer,'unreported');assert.equal(r.guaranteeProven,false)});
test('FC530 escrow inventory ambiguity and production keys block before config lookup',async()=>{for(const opts of [{accounts:[]},{accounts:[syntheticSeller,syntheticSeller]},{more:true},{accounts:[syntheticSeller,{...syntheticSeller,email:'other'}]}]){const m=escrowFixture(opts);assert.equal((await escrowGo(m)).ok,false);assert.equal(m.calls.length,2)}const m=escrowFixture();assert.equal((await escrowGo(m,'$aact_prod_FAKE')).ok,false);assert.equal(m.calls.length,0)});
test('FC530 escrow rejects absent, forbidden or malformed configuration without inventing disabled status',async()=>{for(const opts of [{status:403},{status:404},{config:{}},{config:{enabled:true}},{config:{enabled:true,daysToExpire:46}},{config:{enabled:false,isFeePayer:'false'}}]){const r=await escrowGo(escrowFixture(opts));assert.equal(r.ok,false);assert.equal(r.enabled,undefined);assert.equal(r.configurationChanged,false)}});

function defaultEscrowFixture({config={enabled:false},status=200}={}){
 const calls=[];return {calls,fetchImpl:async(url,o)=>{const u=new URL(url);assert.equal(u.origin,'https://api-sandbox.asaas.com');assert.equal(o.method,'GET');assert.equal(o.body,undefined);assert.equal(o.redirect,'error');calls.push(u.pathname);if(u.pathname==='/v3/myAccount/status/')return reply({general:'APPROVED'});if(u.pathname==='/v3/accounts/escrow')return reply(config,status);throw Error('unexpected')}};
}
const defaultGo=(m,apiKey=key)=>inspectSandboxEscrow({apiKey,fetchImpl:m.fetchImpl,scope:'default'});
test('FC551 default escrow reads only default configuration, not individual seller',async()=>{const m=defaultEscrowFixture({config:{enabled:true,daysToExpire:15,isFeePayer:true}});const r=await defaultGo(m);assert.equal(r.ok,true);assert.equal(r.scope,'default');assert.equal(r.code,'default_escrow_configuration_observed');assert.equal(r.enabled,true);assert.equal(r.daysToExpire,15);assert.equal(r.feePayer,'seller');assert.equal(r.guaranteeProven,false);assert.equal(r.configurationChanged,false);assert.equal(r.financialTransitionAllowed,false);assert.deepEqual(m.calls,['/v3/myAccount/status/','/v3/accounts/escrow'])});
test('FC551 default disabled is observed, not an individual account conclusion',async()=>{const r=await defaultGo(defaultEscrowFixture());assert.equal(r.ok,true);assert.equal(r.enabled,false);assert.equal(r.scope,'default');assert.equal(r.guaranteeProven,false)});
test('FC551 404, forbidden, malformed default stays unknown',async()=>{for(const opts of [{status:404},{status:403},{config:{}},{config:{enabled:true}},{config:{enabled:true,daysToExpire:46}},{config:{enabled:false,isFeePayer:'false'}}]){const r=await defaultGo(defaultEscrowFixture(opts));assert.equal(r.ok,false);assert.equal(r.enabled,undefined);assert.equal(r.configurationChanged,false);assert.equal(r.guaranteeProven,false)}});
test('FC551 production key blocked before network',async()=>{const m=defaultEscrowFixture();assert.equal((await defaultGo(m,'$aact_prod_FAKE')).ok,false);assert.deepEqual(m.calls,[])});
