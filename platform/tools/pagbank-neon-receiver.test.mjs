import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createHandler,parseWebhookKey,createReceiptStore} from './pagbank-neon-receiver.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const key=parseWebhookKey(publicKey.export({format:'der',type:'spki'}).toString('base64'));
const id='CBKS_12345678-1234-1234-1234-123456789ABC';
const reference='fc-pagbank-chargeback-12345';
const body=JSON.stringify({id,transaction:{reference_id:reference,customer_email:'private@example.invalid'}});
const sig=sign('sha256',Buffer.from(body),privateKey).toString('base64');
const request=(b=body,s=sig)=>new Request('https://test.invalid/fc-pagbank-chargeback',{method:'POST',body:b,headers:{'x-payload-signature':s}});
const now=()=>100000;
test('signed receipt minimized and rotating signature handled',async()=>{
 let got;const handler=createHandler({key,store:async(v)=>{got=v},until:now()+1000,now});
 assert.equal((await handler(request(body,'invalid, '+sig))).status,204);
 assert.deepEqual(Object.keys(got).sort(),['digest','id','reference']);assert.equal(got.id,id);assert.equal(got.reference,reference);
});
test('rejects changed, unrelated, oversized, expired or unsigned events',async()=>{
 let writes=0;const store=async()=>writes++;const handler=createHandler({key,store,until:now()+1000,now});
 assert.equal((await handler(request(body+' '))).status,401);
 const other=JSON.stringify({id,transaction:{reference_id:'unrelated'}});assert.equal((await handler(request(other,sign('sha256',Buffer.from(other),privateKey).toString('base64')))).status,422);
 assert.equal((await handler(request('x'.repeat(65537)))).status,413);
 assert.equal((await createHandler({key,store,until:now(),now})(request())).status,503);
 assert.equal((await handler(request(body,''))).status,401);assert.equal(writes,0);
});
test('no acknowledgment of uncommitted receipt',async()=>{
 const handler=createHandler({key,store:async()=>{throw Error('failure')},until:now()+1000,now});
 assert.equal((await handler(request())).status,503);
});
test('only scoped connection and parameterized insert',async()=>{
 assert.throws(()=>createReceiptStore('postgresql://owner:fake@wrong.invalid/fc_webhook_lab?sslmode=require'));
 let sent;const store=createReceiptStore('postgresql://fc_pagbank_ingest:fake@ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech/fc_webhook_lab?sslmode=require',async(url,init)=>{sent={url,body:JSON.parse(init.body)};return Response.json({rowCount:1,rows:[{}]})});
 await store({digest:'a'.repeat(64),id,reference});assert.equal(sent.body.params[1],id);assert.match(sent.body.query,/fc_pagbank_private\.receipt/);
});

test('diagnostics are minimized and never log the signed body or identifiers',async()=>{
 const audit=[];const handler=createHandler({key,store:async()=>{throw Error('private failure')},until:now()+1000,now,audit:v=>audit.push(v)});
 const unrelated=JSON.stringify({id,transaction:{customer_email:'private@example.invalid',reference_id:'unrelated'}});
 assert.equal((await handler(request(unrelated,sign('sha256',Buffer.from(unrelated),privateKey).toString('base64')))).status,422);
 assert.equal((await handler(request())).status,503);
 assert.deepEqual(audit,[{stage:'authenticated_shape_rejected',status:422,idMatches:true,referencePresent:true,referenceMatches:false,dataObject:false},{stage:'authenticated_store_failed',status:503}]);
 assert.doesNotMatch(JSON.stringify(audit),/private|CBKS_|unrelated/);
});
