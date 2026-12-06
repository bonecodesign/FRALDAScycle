import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createLalamoveSandboxReceiver} from '../tools/lalamove-sandbox-webhook-receiver.mjs';
const key='pk_test_fixture',secret='sk_test_fixture',path='/sandbox/lalamove/webhook',now=1796500000000;
const url='https://example.test'+path;
const fixture=()=>{const data={order:{orderId:'o1',status:'COMPLETED'}},timestamp=now/1000;
 return {apiKey:key,timestamp,eventId:'e1',eventType:'ORDER_STATUS_CHANGED',data,
 signature:createHmac('sha256',secret).update([timestamp,'POST',path,'',JSON.stringify(data)].join('\r\n')).digest('hex')};};
const req=(body,options={})=>new Request(url,{method:'POST',body,...options});
const create=db=>createLalamoveSandboxReceiver({db,key,secret,path,now:()=>now});
const forbidden={query:async()=>{assert.fail('unexpected storage access');}};
test('empty handshake returns 200 without database access or side effect',async()=>{
 const response=await create(forbidden)(req(null));
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{reason:'connection_check'});
});
test('wrong method, route, encoding and oversized body rejected before storage',async()=>{
 const receiver=create(forbidden);
 assert.equal((await receiver(new Request(url))).status,405);
 assert.equal((await receiver(new Request(url+'?extra=1',{method:'POST'}))).status,404);
 assert.equal((await receiver(req('x',{headers:{'content-encoding':'gzip'}}))).status,415);
 assert.equal((await receiver(req('x'.repeat(65537)))).status,413);
 assert.equal((await receiver(req('x',{headers:{'content-length':'100000'}}))).status,413);
});
test('tampered signature and malformed JSON cannot reach storage',async()=>{
 const receiver=create(forbidden),event=fixture();event.data.order.status='CANCELED';
 assert.equal((await receiver(req(JSON.stringify(event)))).status,401);
 assert.equal((await receiver(req('{'))).status,401);
});
test('acknowledgement waits for committed inbox result and hides identifiers',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});
 let entered;const start=new Promise(resolve=>{entered=resolve;});
 const db={query:async()=>{entered();await gate;return {rowCount:1,rows:[{}]};}};
 let resolved=false;
 const result=create(db)(req(JSON.stringify(fixture()))).then(r=>{resolved=true;return r;});
 await start;assert.equal(resolved,false);release();
 const response=await result;assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{reason:'received'});
 assert.equal(response.headers.get('cache-control'),'no-store');
});
test('storage failure or unbound order requests redelivery',async()=>{
 for(const db of [{query:async()=>{throw Error('private fixture');}},{query:async()=>({rowCount:0,rows:[]})}]){
 const response=await create(db)(req(JSON.stringify(fixture())));
 assert.equal(response.status,503);assert.deepEqual(await response.json(),{reason:'retry_required'});
 }
});
test('production credentials rejected at initialization',()=>{
 assert.throws(()=>createLalamoveSandboxReceiver({db:forbidden,key:'pk_prod_fixture',secret,path}),/sandbox_configuration_required/);
});
