import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyPagBankSignature} from '../tools/pagbank-sandbox-signature.mjs';
test('ECDSA raw body, tampering and invalid inputs',()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const pem=publicKey.export({type:'spki',format:'pem'});
 const raw=Buffer.from('{"type":"CHARGEBACK"}');
 const signature=sign('sha256',raw,privateKey).toString('base64');
 assert.equal(verifyPagBankSignature(raw,signature,pem),true);
 assert.equal(verifyPagBankSignature(Buffer.concat([raw,Buffer.from(' ')]),signature,pem),false);
 assert.equal(verifyPagBankSignature(raw,'invalid!',pem),false);
 assert.equal(verifyPagBankSignature(raw,signature,'invalid'),false);
 assert.equal(verifyPagBankSignature(Buffer.alloc(65537),signature,pem),false);
});
