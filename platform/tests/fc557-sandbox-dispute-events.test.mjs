import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { classifySandboxEvent } from '../../supabase/functions/asaas-sandbox-webhook/event-candidate.mjs';

test('FC-557: all six payment events are classified as evidence only, preserving exact event identity',()=>{
  const expected={
    PAYMENT_CHARGEBACK_REQUESTED:'payment_chargeback_candidate',
    PAYMENT_CHARGEBACK_DISPUTE:'payment_chargeback_candidate',
    PAYMENT_AWAITING_CHARGEBACK_REVERSAL:'payment_chargeback_reversal_pending_candidate',
    PAYMENT_REFUNDED:'payment_refund_candidate',
    PAYMENT_CONFIRMED:'payment_confirmation_candidate',
    PAYMENT_RECEIVED:'payment_receipt_candidate'
  };
  for(const [event,candidate] of Object.entries(expected)){
    assert.deepEqual(classifySandboxEvent({id:'evt_fixture',event,payment:{id:'pay_fixture',value:20,extra:'discard'}}),
      {kind:'candidate',row:{event_id:'evt_fixture',event_type:event,payment_id:'pay_fixture',candidate}});
  }
});
test('FC-557: four existing transfer events preserve subject isolation',()=>{
  for(const event of ['TRANSFER_PENDING','TRANSFER_DONE','TRANSFER_FAILED','TRANSFER_CANCELLED']){
    assert.deepEqual(classifySandboxEvent({id:'evt_fixture',event,transfer:{id:'transfer_fixture'}}),
      {kind:'candidate',row:{event_id:'evt_fixture',event_type:event,transfer_id:'transfer_fixture',candidate:'transfer_lifecycle_candidate'}});
  }
});
test('FC-557: malformed or ambiguous subjects fail closed',()=>{
  for(const payload of [null,{}, {id:' ',event:'PAYMENT_REFUNDED'},
    {id:'evt',event:'PAYMENT_CHARGEBACK_REQUESTED',payment:{}},
    {id:'evt',event:'PAYMENT_CHARGEBACK_DISPUTE',payment:{id:' '}},
    {id:'evt',event:'PAYMENT_AWAITING_CHARGEBACK_REVERSAL',payment:{id:'pay'},transfer:{id:'transfer'}},
    {id:'evt',event:'TRANSFER_DONE',payment:{id:'pay'},transfer:{id:'transfer'}},
    {id:'evt',event:'TRANSFER_DONE',transfer:{id:123}}]){
    assert.deepEqual(classifySandboxEvent(payload),{kind:'invalid'});
  }
});
test('FC-557: unknown and prototype names are ignored',()=>{
  for(const event of ['PAYMENT_CREATED','UNRECOGNIZED','constructor','__proto__']){
    assert.deepEqual(classifySandboxEvent({id:'evt',event,payment:{id:'pay'}}),{kind:'ignored'});
  }
});
test('FC-557: candidate receiver hashes payload and keeps idempotent inbox-only persistence',async()=>{
  const source=await readFile(new URL('../../supabase/functions/asaas-sandbox-webhook/index.ts',import.meta.url),'utf8');
  assert.match(source,/classifySandboxEvent\(payload\)/);
  assert.match(source,/payload_sha256: await sha256\(raw\)/);
  assert.match(source,/resolution=ignore-duplicates/);
  assert.match(source,/rest\/v1\/asaas_webhook_inbox/);
  assert.match(source,/financialTransitionAllowed: false/);
  assert.doesNotMatch(source,/rest\/v1\/(payment_intents|transactions|premium_subscriptions)/);
});
