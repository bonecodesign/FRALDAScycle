import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyLalamoveSandboxWebhook as verify} from '../tools/lalamove-sandbox-webhook-verifier.mjs';
const key='pk_test_fixture',secret='sk_test_fixture',path='/sandbox/lalamove/webhook',now=1796500000000;
const fixture=()=>{const data={order:{orderId:'o1',status:'COMPLETED'}};const timestamp=now/1000;
return {apiKey:key,timestamp,eventId:'e1',eventType:'ORDER_STATUS_CHANGED',eventVersion:'v3',data,
signature:createHmac('sha256',secret).update(timestamp+'\r\nPOST\r\n'+path+'\r\n\r\n'+JSON.stringify(data)).digest('hex')};};
const run=(e,overrides={})=>verify({key,secret,path,now,rawBody:Buffer.from(JSON.stringify(e)),...overrides});
test('signed data verifies without treating envelope metadata as authenticated',()=>{
 const e=fixture(),r=run(e);assert.equal(r.ok,true);assert.equal(r.metadataAuthenticated,false);assert.equal(r.reconciliationOnly,true);
 const changed=run({...e,eventId:'e2',eventType:'ORDER_EDITED'});
 assert.equal(changed.ok,true);assert.equal(changed.signedDataDigest,r.signedDataDigest);assert.notEqual(changed.rawBodyDigest,r.rawBodyDigest);
});
test('tampered data, signature, key or path rejected',()=>{
 const e=fixture();assert.equal(run({...e,data:{order:{orderId:'o2'}}}).ok,false);
 assert.equal(run({...e,signature:'0'.repeat(64)}).ok,false);
 assert.equal(run({...e,apiKey:'pk_test_other'}).ok,false);
 assert.equal(run(e,{path:'/wrong'}).ok,false);
});
test('production credentials, stale and future timestamps fail closed',()=>{
 const e=fixture();assert.equal(run(e,{key:'pk_prod_fixture'}).ok,false);
 assert.equal(run(e,{now:now+86700001}).reason,'timestamp_rejected');
 assert.equal(run(e,{now:now-300001}).reason,'timestamp_rejected');
 assert.equal(run(e,{now:now+86400000}).ok,true);
});
test('bounded raw body and strict hex required',()=>{
 assert.equal(run(fixture(),{rawBody:Buffer.alloc(65537)}).ok,false);
 assert.equal(run(fixture(),{rawBody:Buffer.from('{')}).ok,false);
 assert.equal(run({...fixture(),signature:'x'.repeat(64)}).ok,false);
});
