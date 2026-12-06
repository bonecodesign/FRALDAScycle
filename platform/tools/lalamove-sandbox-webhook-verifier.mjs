import {createHmac,createHash,timingSafeEqual} from 'node:crypto';

// Offline sandbox verifier per April 2026 provider tutorial, page 8.
// The signature covers timestamp, method, configured path and data ONLY.
// Event ID/type/version are untrusted routing hints, not signed authority.
export function verifyLalamoveSandboxWebhook({rawBody,key,secret,path,now=Date.now()}={}){
 const fail=reason=>({ok:false,reason});
 if(typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||
    typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret)||
    typeof path!=='string'||!/^\/[A-Za-z0-9/_-]{1,200}$/.test(path)||
    !Number.isFinite(now))return fail('configuration_rejected');
 if(!Buffer.isBuffer(rawBody)||rawBody.length===0||rawBody.length>65536)return fail('body_rejected');
 try {
  const event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(rawBody));
  if(event?.apiKey!==key||!Number.isSafeInteger(event.timestamp)||event.timestamp<=0||
     !/^[a-f0-9]{64}$/.test(event.signature??'')||
     !event.data||typeof event.data!=='object'||Array.isArray(event.data))return fail('envelope_rejected');
  // Provider timestamps are seconds. Permit documented 24-hour retries,
  // with five minutes of clock skew. Do not treat this as deduplication.
  const age=now-event.timestamp*1000;
  if(age< -300000||age>86700000)return fail('timestamp_rejected');
  const body=JSON.stringify(event.data);
  const signed=[String(event.timestamp),'POST',path,'',body].join('\r\n');
  const expected=createHmac('sha256',secret).update(signed).digest();
  if(!timingSafeEqual(expected,Buffer.from(event.signature,'hex')))return fail('signature_rejected');
  return {ok:true,signedDataDigest:createHash('sha256').update(signed).digest('hex'),
    rawBodyDigest:createHash('sha256').update(rawBody).digest('hex'),
    metadataAuthenticated:false,reconciliationOnly:true};
 }catch{return fail('body_rejected');}
}
