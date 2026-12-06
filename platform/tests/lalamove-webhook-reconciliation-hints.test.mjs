import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyLalamoveEvent} from '../tools/lalamove-webhook-reconciliation-hints.mjs';
const fixture=()=>({eventId:'e1',eventVersion:'v3',eventType:'ORDER_STATUS_CHANGED',timestamp:1796500000,data:{order:{orderId:'o1',status:'COMPLETED',shareLink:'https://example.test/private'}}});
const classify=(event,extra={})=>classifyLalamoveEvent({authenticated:true,event,boundOrderId:'o1',...extra});
test('untrusted webhook cannot establish authentication from its own fields',()=>{
 const event={...fixture(),authenticated:true};
 const r=classifyLalamoveEvent({event,boundOrderId:'o1'});
 assert.equal(r.decision,'authentication_required');
 assert.equal(r.financialReleaseAllowed,false);
});
test('bound event requests reconciliation only; no status or private payload emitted',()=>{
 const r=classify(fixture());
 assert.equal(r.decision,'reconcile_bound_order');
 assert.equal(r.shipmentMutationAllowed,false);
 assert.equal(r.financialReleaseAllowed,false);
 assert.match(r.digest,/^[a-f0-9]{64}$/);
 assert.ok(!JSON.stringify(r).includes('private'));
 assert.ok(!JSON.stringify(r).includes('COMPLETED'));
});
test('invalid version, order, event type and timestamp fail closed',()=>{
 for(const changes of [{eventVersion:'v2'},{eventId:'bad/id'},{eventType:'WALLET_BALANCE_CHANGED'},{data:{order:{orderId:'o2'}}}]){
  assert.equal(classify({...fixture(),...changes}).decision,'unsupported_or_unbound');
 }
 assert.equal(classify({...fixture(),timestamp:NaN}).decision,'invalid_timestamp');
});
test('duplicate identity and conflicting identity are distinguished',()=>{
 const event=fixture(),priorDigest=classify(event).digest;
 assert.equal(classify(event,{priorDigest}).decision,'duplicate_identity');
 assert.equal(classify({...event,timestamp:event.timestamp+1},{priorDigest}).decision,'event_identity_conflict');
});
test('changes to price, replacement or editing require manual review',()=>{
 for(const eventType of ['ORDER_AMOUNT_CHANGED','ORDER_REPLACED','ORDER_EDITED']){
  const r=classify({...fixture(),eventType});
  assert.equal(r.decision,'manual_review');
  assert.equal(r.financialReleaseAllowed,false);
 }
});
