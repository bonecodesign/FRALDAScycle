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


test('FC-574: receiver contract fails closed with malformed payload and unavailable inbox',async()=>{
  const {createHash,webcrypto}=await import('node:crypto');
  const {stripTypeScriptTypes}=await import('node:module');
  const {runInNewContext}=await import('node:vm');
  const token='FC574-fictitious-test-token';
  const digest=createHash('sha256').update(token).digest('hex');
  const source=await readFile(new URL('../../supabase/functions/asaas-sandbox-webhook/index.ts',import.meta.url),'utf8');
  const marker=/const TOKEN_SHA256 = "[a-f0-9]{64}";/g;
  assert.equal((source.match(marker)||[]).length,1);
  const script=source.replace(marker,'const TOKEN_SHA256 = "'+digest+'";')
    .replace('import { classifySandboxEvent } from "./event-candidate.mjs";','');
  let handler, calls=0, mode='ok', configured=true;
  const endpoint='http://fc574.invalid';
  const seen=new Set();
  runInNewContext(stripTypeScriptTypes(script),{
    classifySandboxEvent,crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,Response,AbortSignal,
    Deno:{serve:h=>{handler=h;},env:{get:n=>configured?({SUPABASE_URL:endpoint,SUPABASE_SERVICE_ROLE_KEY:'synthetic-key'})[n]:undefined}},
    fetch:async(url,options)=>{
      calls++;
      assert.equal(url,endpoint+'/rest/v1/asaas_webhook_inbox');
      assert.equal(options.redirect,'error');
      assert.equal(options.headers.prefer,'resolution=ignore-duplicates,return=representation');
      const row=JSON.parse(options.body);
      if(mode==='throw')throw Error('mock connection failure');
      if(mode==='http')return new Response('',{status:503});
      if(mode==='json')return new Response('not json',{status:200});
      if(mode==='object')return Response.json({});
      if(mode==='wrong')return Response.json([{event_id:'wrong'}]);
      if(mode==='multiple')return Response.json([row,row]);
      if(seen.has(row.event_id))return Response.json([]);
      seen.add(row.event_id);
      return Response.json([row],{status:201});
    }
  },{timeout:1000});
  const call=(body,t=token)=>handler(new Request(endpoint,{method:'POST',headers:{'asaas-access-token':t},body}));
  const check=async(r,status,code)=>{
    assert.equal(r.status,status);const b=await r.json();if(code)assert.equal(b.code,code);return b;
  };
  const payload=JSON.stringify({id:'fixture-event',event:'PAYMENT_CHARGEBACK_REQUESTED',payment:{id:'fixture-payment'}});
  await check(await call(payload,'wrong'),401,'unauthenticated');
  for(const invalid of ['null','[]','42','"text"','{}'])await check(await call(invalid),400,'invalid_event');
  await check(await call('{'),400,'invalid_payload');
  await check(await handler({method:'POST',headers:new Headers({'asaas-access-token':token}),arrayBuffer:async()=>{throw Error('mock read failure');}}),400,'invalid_payload');
  assert.equal(calls,0);
  configured=false;
  await check(await call(payload),503,'inbox_unavailable');
  assert.equal(calls,0);
  configured=true;
  for(mode of ['throw','http','json','object','wrong','multiple'])await check(await call(payload),503,'inbox_unavailable');
  mode='ok';
  const first=await check(await call(payload),200);
  assert.equal(first.duplicate,false);assert.equal(first.financialTransitionAllowed,false);
  const duplicate=await check(await call(payload),200);
  assert.equal(duplicate.duplicate,true);assert.equal(duplicate.financialTransitionAllowed,false);
});
