import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import deployedModule,{createLabHandler,createLabReceiptStore} from '../tools/fc583-neon-webhook-lab.mjs';
const path='/fc-lalamove-v3',origin='https://example.invalid';
const key='pk_test_fixture',secret='sk_test_fixture',now=Date.parse('2030-01-01T00:00:00Z');
function signed(orderId='fixture-order'){
 const timestamp=now/1000,data={order:{orderId,status:'COMPLETED'}};
 const signature=createHmac('sha256',secret).update([String(timestamp),'POST',path,'',JSON.stringify(data)].join('\r\n')).digest('hex');
 return {apiKey:key,timestamp,signature,data,eventType:'UNTRUSTED_HINT'};
}
const req=(body,url=origin+path)=>new Request(url,{method:'POST',body});
test('FC583 inactive receiver rejects all callbacks without touching storage',async()=>{
 let calls=0;const h=createLabHandler({mode:'inactive',key,secret,store:async()=>{calls++;return 'inserted';}});
 assert.equal((await h(new Request(origin+'/health'))).status,200);
 assert.equal((await h(req(JSON.stringify(signed())))).status,503);
 assert.equal((await h(req(null))).status,503);assert.equal(calls,0);
});
test('FC583 active handler authenticates path and data, persists digests only before ack',async()=>{
 const receipts=[];const h=createLabHandler({mode:'active',key,secret,now:()=>now,store:async row=>{receipts.push(row);return receipts.length===1?'inserted':'duplicate';}});
 assert.equal((await h(req(null))).status,200);assert.equal(receipts.length,0);
 const body=signed();assert.equal((await h(req(JSON.stringify(body)))).status,200);
 assert.deepEqual(Object.keys(receipts[0]).sort(),['orderDigest','rawDigest','signedDigest']);
 assert.ok(Object.values(receipts[0]).every(v=>/^[a-f0-9]{64}$/.test(v)));
 assert.equal((await h(req(JSON.stringify({...body,eventType:'changed'})))).status,200);
 assert.equal(receipts[1].signedDigest,receipts[0].signedDigest);
 assert.equal((await h(req(JSON.stringify({...body,data:{order:{orderId:'tampered'}}})))).status,401);
 assert.equal((await h(req(JSON.stringify(body),origin+'/other'))).status,404);
 assert.equal((await h(req('x'.repeat(65537)))).status,400);assert.equal(receipts.length,2);
});
test('FC583 storage failure is not acknowledged as success',async()=>{
 const h=createLabHandler({mode:'active',key,secret,now:()=>now,store:async()=>{throw Error('fixture');}});
 assert.equal((await h(req(JSON.stringify(signed())))).status,503);
});
test('FC583 receipt transport only permits restricted lab identity and fixed parameterized SQL',async()=>{
 const url='postgresql://fc_webhook_receiver:fixture@ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech/fc_webhook_lab?sslmode=require';
 assert.throws(()=>createLabReceiptStore(url.replace('fc_webhook_receiver','fc_webhook_lab_owner')));
 assert.throws(()=>createLabReceiptStore(url.replace('ep-round-hat-be9qj4p4','ep-unrelated')));
 const fake='a'.repeat(64);let calls=0;
 const store=createLabReceiptStore(url,async(endpoint,o)=>{
  calls++;assert.equal(endpoint,'https://ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech/sql');
  const data=JSON.parse(o.body);assert.ok(data.query.includes('VALUES($1,$2,$3)'));assert.deepEqual(data.params,[fake,fake,fake]);assert.equal(o.redirect,'error');
  return Response.json({rowCount:1});
 });
 assert.equal(await store({signedDigest:fake,rawDigest:fake,orderDigest:fake}),'inserted');
 await assert.rejects(store({signedDigest:'invalid',rawDigest:fake,orderDigest:fake}));assert.equal(calls,1);
});

test('FC584 Neon runtime entry exports a fetch method',async()=>{
 assert.equal(typeof deployedModule.fetch,'function');
 const r=await deployedModule.fetch(new Request(origin+'/health'));
 assert.equal(r.status,200);
});

test('FC589 identifies effective build and mode consistently for health and callback without disclosing credentials',async()=>{
 for(const mode of ['inactive','active']){
  const h=createLabHandler({mode,key,secret,now:()=>now,store:async()=>{throw Error('no write expected');}});
  const health=await h(new Request(origin+'/health'));
  const callback=await h(req(null));
  for(const r of [health,callback]){
   assert.equal(r.headers.get('x-fc-build'),'FC589');
   assert.equal(r.headers.get('x-fc-mode'),mode);
   assert.equal(r.headers.get('cache-control'),'no-store');
   assert.doesNotMatch(JSON.stringify([...r.headers]),/pk_test|sk_test/);
  }
  assert.equal(callback.status,mode==='active'?200:503);
 }
 const missing=createLabHandler({mode:'active',key,secret});
 const r=await missing(new Request(origin+'/health'));
 assert.equal(r.headers.get('x-fc-mode'),'inactive');
});
