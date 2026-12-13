import assert from 'node:assert/strict';
import test from 'node:test';
import {reconcileExistingChargeback} from '../tools/fc575-chargeback-readonly-reconciliation.mjs';

const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const payment={id:'pay_fixture',customer:'cus_fixture',externalReference:'fraldacycle-fc522-synthetic-card-v1',description:'FraldaCycle FC522 cartao ficticio exclusivo Sandbox',billingType:'CREDIT_CARD',value:20,status:'REFUNDED',refunds:[{status:'DONE',value:20}]};
const customer={id:'cus_fixture',externalReference:'fraldacycle-fc492-synthetic-customer-v1',name:'FraldaCycle Cliente Teste',notificationDisabled:true,cpfCnpj:'99991111140'};
const rows=[
 {id:'fixture_1',type:'CHARGEBACK',value:-19.12,paymentId:payment.id},
 {id:'fixture_2',type:'CHARGEBACK_REVERSAL',value:19.12,paymentId:payment.id},
 {id:'fixture_3',type:'PAYMENT_REVERSAL',value:-20,paymentId:payment.id},
 {id:'fixture_4',type:'PAYMENT_FEE_REVERSAL',value:0.88,paymentId:payment.id},
];
function fixture({statement=rows,lookup=[payment],exact=payment,dispute={status:'DONE',payment:payment.id,installment:null},hasMore=false}={}){
 const calls=[];
 const fetchImpl=async(url,options)=>{
  calls.push(url);
  assert.equal(options.method,'GET');
  assert.equal(options.redirect,'error');
  assert.equal(options.body,undefined);
  assert.equal(options.headers.access_token,key);
  const u=new URL(url);
  assert.equal(u.origin,'https://api-sandbox.asaas.com');
  const path=u.pathname;
  if(path==='/v3/myAccount/status/')return Response.json({general:'APPROVED'});
  if(path==='/v3/customers'){assert.equal(u.searchParams.get('externalReference'),customer.externalReference);return Response.json({data:[customer],hasMore:false});}
  if(path==='/v3/payments'){assert.equal(u.searchParams.get('externalReference'),payment.externalReference);return Response.json({data:lookup,hasMore:false});}
  if(path==='/v3/payments/'+payment.id)return Response.json(exact);
  if(path==='/v3/payments/'+payment.id+'/chargeback')return Response.json(dispute);
  if(path==='/v3/financialTransactions'){
   assert.equal(u.searchParams.get('startDate'),'2026-12-06');
   assert.equal(u.searchParams.get('finishDate'),'2026-12-06');
   assert.equal(u.searchParams.get('limit'),'100');
   assert.equal(u.searchParams.has('paymentId'),false);
   return Response.json({data:statement,hasMore});
  }
  assert.fail('unexpected request');
 };
 return {fetchImpl,calls};
}
const go=(f,extra={})=>reconcileExistingChargeback({apiKey:key,fetchImpl:f.fetchImpl,...extra});
test('FC575 correlates only the existing payment; no write or raw identity output',async()=>{
 const f=fixture();
 let matched=0;
 const r=await go(f,{matchInbox:async id=>{assert.equal(id,payment.id);matched++;return {refundMatches:1,disputeMatches:0,reconciledRefundMatches:0};}});
 assert.equal(r.ok,true);assert.equal(r.netCents,-1912);assert.equal(r.refundInboxIdentityVerified,true);
 assert.equal(r.disputeEventObserved,false);assert.equal(r.internalReconciliationObserved,false);assert.equal(r.financialTransitionAllowed,false);assert.equal(matched,1);
 assert.doesNotMatch(JSON.stringify(r),/pay_fixture|cus_fixture|SYNTHETIC_FIXTURE|fixture_[1-4]/);
});
test('FC575 refuses to promote API-only results to cross-system proof',async()=>{
 const r=await go(fixture());
 assert.equal(r.ok,false);assert.equal(r.code,'inbox_adapter_required');assert.equal(r.statementVerified,true);
});
test('FC575 refuses production key before network',async()=>{
 const f=fixture();const r=await go(f,{apiKey:'$aact_prod_TEST'});
 assert.equal(r.ok,false);assert.equal(f.calls.length,0);
});
test('FC575 rejects ambiguous payment identity, unfinished refund and mismatched dispute',async()=>{
 for(const [opts,code] of [
  [{lookup:[payment,payment]},'ambiguous_reference'],
  [{exact:{...payment,customer:'cus_other'}},'payment_mismatch'],
  [{exact:{...payment,refunds:[{status:'PENDING',value:20}]}},'refund_not_proven'],
  [{dispute:{status:'DONE',payment:'pay_other'}},'chargeback_identity_not_proven'],
 ]){
  const f=fixture(opts);const r=await go(f,{matchInbox:()=>assert.fail('should not match')});
  assert.equal(r.ok,false);assert.equal(r.code,code);
 }
});
test('FC575 rejects amount, duplicate, missing linkage, extra linked rows and incomplete page',async()=>{
 for(const [opts,code] of [
  [{statement:rows.map((x,i)=>i===0?{...x,value:-19.11}:x)},'statement_mismatch'],
  [{statement:[...rows,rows[0]]},'statement_invalid'],
  [{statement:rows.map((x,i)=>i===0?{...x,paymentId:null}:x)},'statement_linkage_incomplete'],
  [{statement:[...rows,{id:'extra',paymentId:payment.id,type:'UNKNOWN',value:1}]},'statement_linkage_incomplete'],
  [{hasMore:true},'statement_incomplete'],
 ]){
  const r=await go(fixture(opts),{matchInbox:()=>assert.fail('should not match')});
  assert.equal(r.ok,false);assert.equal(r.code,code);
 }
});
test('FC575 ignores unrelated unlinked relevant transaction when four FC522 rows are explicitly linked',async()=>{
 const unrelated={id:'other_unlinked',paymentId:null,type:'CHARGEBACK',value:-1};
 const f=fixture({statement:[...rows,unrelated]});
 const r=await go(f,{matchInbox:async()=>({refundMatches:1,disputeMatches:0,reconciledRefundMatches:0})});
 assert.equal(r.ok,true);assert.equal(r.statementVerified,true);assert.equal(r.netCents,-1912);
 assert.doesNotMatch(JSON.stringify(r),/other_unlinked/);
});
test('FC575 ignores unrelated identified transaction but rejects unmatched inbox',async()=>{
 const f=fixture({statement:[...rows,{id:'other',paymentId:'pay_other',type:'PAYMENT_RECEIVED',value:99}]});
 const r=await go(f,{matchInbox:async()=>({refundMatches:0,disputeMatches:0,reconciledRefundMatches:0})});
 assert.equal(r.ok,false);assert.equal(r.code,'inbox_identity_not_proven');
});

import {createHash} from 'node:crypto';
import {runSeparatedReconciliation} from '../tools/fc576-separated-readonly.mjs';
const now=1797120000;
const challenge=(id=payment.id,issued=now)=>{
 const context='v1:'+issued+':'+('a'.repeat(32))+':1:0:0';
 return context+':'+createHash('sha256').update('FraldaCycle:FC576:separated:'+context+':'+id).digest('hex');
};
const envFor=token=>({ASAAS_SANDBOX_API_KEY:key,FC576_SEPARATED_APPROVAL:'CONSULTAR_FC522_SEPARADO_READONLY',FC576_INBOX_COMPARISON:token});
test('FC576 separated matches only exact identity and preserves evidence limits',async()=>{
 const token=challenge(),f=fixture();
 const r=await runSeparatedReconciliation({env:envFor(token),fetchImpl:f.fetchImpl,nowSeconds:now});
 assert.equal(r.ok,true);assert.equal(r.refundInboxIdentityVerified,true);
 assert.equal(r.evidenceMode,'separated_readonly');assert.equal(r.directDatabaseSessionVerified,false);
 assert.equal(r.internalReconciliationObserved,false);assert.equal(r.disputeEventObserved,false);
 assert.equal(r.financialTransitionAllowed,false);
 assert.ok(!JSON.stringify(r).includes(token));assert.ok(!JSON.stringify(r).includes(payment.id));
});
test('FC576 separated rejects wrong identity without publishing digest',async()=>{
 const token=challenge('pay_other'),f=fixture();
 const r=await runSeparatedReconciliation({env:envFor(token),fetchImpl:f.fetchImpl,nowSeconds:now});
 assert.equal(r.ok,false);assert.equal(r.code,'inbox_identity_not_proven');
 assert.ok(!JSON.stringify(r).includes(token));assert.equal(r.financialTransitionAllowed,false);
});
test('FC576 separated fails closed before network for stale, invalid or unauthorized token',async()=>{
 for(const env of [envFor(challenge(payment.id,now-86401)),envFor('bad'),{...envFor(challenge()),NODE_ENV:'production'},{...envFor(challenge()),FC576_SEPARATED_APPROVAL:''}]){
  const f=fixture(),r=await runSeparatedReconciliation({env,fetchImpl:f.fetchImpl,nowSeconds:now});
  assert.equal(r.ok,false);assert.equal(f.calls.length,0);assert.equal(r.financialTransitionAllowed,false);
 }
});

test('FC576 requires documented final chargeback and explicit matching payment identity',async()=>{
 for(const [dispute,code] of [
  ...['REQUESTED','IN_DISPUTE','DISPUTE_LOST','REVERSED'].map(status=>[{status,payment:payment.id},'chargeback_not_final']),
  [{status:'REJECTED',payment:payment.id},'chargeback_unknown_status'],
  [{status:'unexpected_private_value',payment:payment.id},'chargeback_unknown_status'],
  [{status:'DONE'},'chargeback_identity_not_proven'],
  [{status:'DONE',payment:payment.id,paymentId:'pay_other'},'chargeback_identity_not_proven'],
  [{status:'DONE',payment:payment.id,installment:'ins_fixture'},'chargeback_identity_not_proven'],
  [null,'chargeback_invalid_response'],
 ]){
  const f=fixture({dispute});
  const r=await go(f,{matchInbox:()=>assert.fail('must not compare')});
  assert.equal(r.ok,false);assert.equal(r.code,code);
  assert.equal(r.financialTransitionAllowed,false);
  assert.ok(!f.calls.some(url=>url.includes('/financialTransactions')));
  assert.doesNotMatch(JSON.stringify(r),/unexpected_private_value|pay_fixture|pay_other|ins_fixture/);
 }
});
