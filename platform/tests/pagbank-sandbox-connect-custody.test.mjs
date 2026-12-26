import assert from 'node:assert/strict';
import test from 'node:test';
import {runPagBankConnectCustody} from '../tools/pagbank-sandbox-connect-custody.mjs';

const cfg={token:'sandbox_primary_token_fixture',clientId:'client_fixture_123',clientSecret:'secret_fixture_123',primaryAccountId:'ACCO_PRIMARY-12345678',sellerEmail:'seller@sandbox.pagseguro.com.br',runKey:'123'};
const reply=(value,status=200)=>new Response(value==null?'':JSON.stringify(value),{status});
function fixture(changeReadback=()=>{}){
 const calls=[];let custody='HELD',releasedAt=null,refunded=0,reference;
 const receivers=()=>[{account:{id:cfg.primaryAccountId},amount:{value:100,refunded:refunded?100:0},configurations:{custody:{apply:false}}},{account:{id:'ACCO_SELLER-12345678'},amount:{value:900,refunded:refunded?900:0},configurations:{custody:{apply:true,status:custody,release:{released_at:releasedAt}}}}];
 return {calls,fetchImpl:async(url,o)=>{const u=new URL(url),body=o.body?JSON.parse(o.body):undefined;calls.push({method:o.method,path:u.pathname,body,headers:o.headers});
  assert.equal(u.origin,'https://sandbox.api.pagseguro.com');assert.equal(o.redirect,'error');
  if(u.pathname==='/oauth2/authorize/sms')return reply({authorization_id:'ASMS_FIXTURE-12345678'});
  if(u.pathname==='/oauth2/token')return reply({access_token:'delegated_fixture_token',account_id:'ACCO_SELLER-12345678'});
  if(u.pathname==='/orders'&&o.method==='POST'){reference=body.reference_id;return reply({reference_id:reference,id:'ORDE_FIXTURE-12345678',charges:[{id:'CHAR_FIXTURE-12345678',status:'PAID',links:[{rel:'SPLIT',type:'GET',href:'https://sandbox.api.pagseguro.com/splits/SPLI_FIXTURE-12345678'}]}]},201);}
  if(u.pathname==='/splits/SPLI_FIXTURE-12345678'&&o.method==='GET'){
   const split={id:'SPLI_FIXTURE-12345678',receivers:receivers()};
   if(refunded)changeReadback({split});
   return reply(split);
  }
  if(u.pathname.endsWith('/custody/release')){custody='RELEASED';releasedAt='2026-12-16T18:00:00-03:00';return reply(null,200);}
  if(u.pathname==='/charges/CHAR_FIXTURE-12345678/cancel'){refunded=1000;return reply({id:'CHAR_FIXTURE-12345678',status:'CANCELED'});}
  if(u.pathname==='/orders/ORDE_FIXTURE-12345678'){
   const order={id:'ORDE_FIXTURE-12345678',reference_id:reference,charges:[{
    id:'CHAR_FIXTURE-12345678',status:'CANCELED',amount:{value:1000,currency:'BRL',summary:{refunded:1000}},
    links:[{rel:'SPLIT',type:'GET',href:'https://sandbox.api.pagseguro.com/splits/SPLI_FIXTURE-12345678'}],
   }]};
   changeReadback({order});
   return reply(order);
  }
  throw Error('unexpected '+o.method+' '+u.pathname);
 }};
}

test('Connect mock proves delegated seller isolation from the authoritative token binding without leaking credentials',async()=>{const f=fixture(),r=await runPagBankConnectCustody({...cfg,fetchImpl:f.fetchImpl,mode:'connect'});assert.equal(r.ok,true);assert.equal(r.connectAuthorized,true);assert.equal(r.sellerIsolated,true);assert.doesNotMatch(JSON.stringify(r),/fixture_token|seller@/);assert.equal(f.calls.length,2);});
test('custody release observes HELD then RELEASED with exact split amounts',async()=>{const f=fixture(),r=await runPagBankConnectCustody({...cfg,fetchImpl:f.fetchImpl,mode:'custody-release'});assert.equal(r.ok,true);assert.equal(r.custodyHeld,true);assert.equal(r.custodyReleased,true);assert.equal(r.primaryCents+r.sellerCents,r.amountCents);});
test('held split cancellation matches the buyer and the two receivers in a synthetic response',async()=>{const f=fixture(),r=await runPagBankConnectCustody({...cfg,fetchImpl:f.fetchImpl,mode:'custody-refund'});assert.equal(r.ok,true);assert.equal(r.custodyHeld,true);assert.equal(r.refundReconciled,true);assert.equal(r.refundedCents,r.amountCents);});
test('same primary and seller account is rejected before any order',async()=>{const f=fixture(),bad={...f.fetchImpl};const custom=async(url,o)=>{if(new URL(url).pathname==='/oauth2/token')return reply({access_token:'delegated_fixture_token',account_id:cfg.primaryAccountId});return f.fetchImpl(url,o);};const r=await runPagBankConnectCustody({...cfg,fetchImpl:custom,mode:'custody-release'});assert.equal(r.code,'seller_not_isolated');assert.equal(f.calls.some(x=>x.path==='/orders'),false);});
test('missing Connect credential never reaches network',async()=>{const f=fixture(),r=await runPagBankConnectCustody({...cfg,clientSecret:'',fetchImpl:f.fetchImpl});assert.equal(r.code,'connect_client_secret_required');assert.deepEqual(f.calls,[]);});

async function refundWith(edit){
 const f=fixture(edit);
 const result=await runPagBankConnectCustody({...cfg,fetchImpl:f.fetchImpl,mode:'custody-refund'});
 assert.equal(f.calls.filter(c=>c.path.endsWith('/cancel')).length,1);
 assert.equal(f.calls.filter(c=>c.path==='/orders').length,1);
 assert.doesNotMatch(JSON.stringify(result),/ACCO_|ORDE_|CHAR_|SPLI_|fixture_token|seller@/);
 return result;
}

test('a matching total cannot hide incorrect individual refunds, extra accounts or missing amounts',async()=>{
 for(const edit of [
  a=>{a[0].amount.refunded=900;a[1].amount.refunded=100;},
  a=>{a[0].amount.refunded=1000;delete a[1].amount.refunded;},
  a=>{a[0].amount.refunded='100';},
  a=>{a[0].amount.value=101;},
  a=>{a[1].account.id=a[0].account.id;},
  a=>{a[1].account.id='ACCO_OTHER-12345678';},
  a=>{a.push({...a[1],amount:{value:1,refunded:0}});},
  a=>{a[0].amount.refunded=0;a[1].amount.refunded=0;},
 ]){
  const result=await refundWith(({split})=>{if(split)edit(split.receivers);});
  assert.equal(result.ok,false);
  assert.equal(result.refundReconciled,false);
  assert.equal(result.code,'refund_not_reconciled');
 }
});

test('receiver evidence requires the same order, charge, split, currency and full buyer refund',async()=>{
 for(const edit of [
  o=>{o.id='ORDE_OTHER-12345678';},o=>{o.reference_id='other';},
  o=>{o.charges[0].amount.summary.refunded=0;},o=>{delete o.charges[0].amount.summary;},
  o=>{o.charges[0].amount.currency='USD';},o=>{o.charges[0].amount.value=900;},
  o=>{o.charges[0].status='PAID';},o=>{o.charges.push(o.charges[0]);},
  o=>{o.charges[0].links[0].href='https://sandbox.api.pagseguro.com/splits/SPLI_OTHER-12345678';},
 ]){
  const result=await refundWith(({order})=>{if(order)edit(order);});
  assert.equal(result.refundReconciled,false);
 }
 const mismatch=await refundWith(({split})=>{if(split)split.id='SPLI_OTHER-12345678';});
 assert.equal(mismatch.refundReconciled,false);
});

test('receiver order is immaterial and the sandbox readback never proves external settlement',async()=>{
 const result=await refundWith(({split})=>split?.receivers.reverse());
 assert.equal(result.refundReconciled,true);
 assert.equal(result.independentSettlementVerified,false);
 assert.equal(result.primaryRefundedCents,100);
 assert.equal(result.sellerRefundedCents,900);
});
