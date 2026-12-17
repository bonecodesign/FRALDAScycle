import {createPublicKey,verify} from 'node:crypto';
export function verifyPagBankSignature(raw,signature,publicKey){
 if(!Buffer.isBuffer(raw)||raw.length===0||raw.length>65536||typeof signature!=='string'||signature.length>512||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(signature)) return false;
 try{
 const key=createPublicKey(publicKey);
 if(key.asymmetricKeyType!=='ec')return false;
 const bytes=Buffer.from(signature,'base64');
 if(bytes.toString('base64')!==signature)return false;
 return verify('sha256',raw,key,bytes);
 }catch{return false;}
}
