import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createPagBankReceiver} from '../tools/pagbank-sandbox-webhook-receiver.mjs';
test('authenticated receipt only acknowledges after persistence',async()=>{
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const pem=publicKey.export({type:'spki',format:'pem'});
 const body='{"type":"CHARGEBACK"}';
 const signature=sign('sha256',Buffer.from(body),privateKey).toString('base64');
 const request=(value=body)=>new Request('https://example.invalid/',{method:'POST',body:value,headers:{'x-payload-signature':signature}});
 const receipts=[];
 const receiver=createPagBankReceiver({publicKey:pem,persist:async digest=>receipts.push(digest)});
 assert.equal((await receiver(request())).status,204);
 assert.match(receipts[0],/^[a-f0-9]{64}$/);
 assert.equal((await receiver(request(body+' '))).status,401);
 assert.equal(receipts.length,1);
 const failing=createPagBankReceiver({publicKey:pem,persist:async()=>{throw Error('failure')}});
 assert.equal((await failing(request())).status,503);
});
