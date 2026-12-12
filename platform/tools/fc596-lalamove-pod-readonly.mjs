import {createHmac,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const statuses=new Set(['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED','CANCELED','REJECTED','EXPIRED']);
const podStatuses=new Set(['PENDING','DELIVERED','SIGNED','FAILED']);
const digits=x=>typeof x==='string'?x.replace(/[\s()+-]/g,''):'';
const phoneMatches=(x,p)=>[digits(p),digits(p).slice(2)].includes(digits(x));
export async function inspectFC596({key,secret,phone,orderId,expectedDigest,fetchImpl=fetch,now=Date.now}={}){
 const fail=reason=>({ok:false,reason,environment:'sandbox',financialReleaseAllowed:false});
 if(typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||key.includes(':')||typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret)||typeof phone!=='string'||!/^\+55[1-9]\d9\d{8}$/.test(phone)||typeof orderId!=='string'||!/^\d{12,19}$/.test(orderId))return fail('guard_rejected');
 if(!/^[a-f0-9]{64}$/.test(expectedDigest??'')||createHmac('sha256',secret).update('fc583-order:'+orderId).digest('hex')!==expectedDigest)return fail('order_digest_mismatch');
 try{
  const path='/v3/orders/'+orderId,t=String(now()),sig=createHmac('sha256',secret).update([t,'GET',path,'',''].join('\r\n')).digest('hex');
  const r=await fetchImpl('https://rest.sandbox.lalamove.com'+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),headers:{authorization:'hmac '+key+':'+t+':'+sig,market:'BR','request-id':randomUUID(),accept:'application/json'}});
  if(r.status!==200)return {...fail('detail_http_error'),httpStatus:Number.isInteger(r.status)?r.status:null};
  const d=(await r.json())?.data;
  if(d?.orderId!==orderId||!Array.isArray(d.stops)||d.stops.length!==2||d.stops[0]?.name!=='FC596 TEST SENDER'||d.stops[1]?.name!=='FC596 TEST RECIPIENT'||!d.stops.every(s=>phoneMatches(s?.phone,phone)))return fail('identity_unconfirmed');
  const p=d.stops[1].POD;
  let httpsImage=false;
  try{if(typeof p?.image==='string'){const u=new URL(p.image);httpsImage=u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password;}}catch{}
  const deliveredAtValid=typeof p?.deliveredAt==='string'&&Number.isFinite(Date.parse(p.deliveredAt));
  const podStatus=podStatuses.has(p?.status)?p.status:p==null?'ABSENT':'UNKNOWN';
  const status=statuses.has(d.status)?d.status:'UNKNOWN';
  const podMetadataVerified=status==='COMPLETED'&&['DELIVERED','SIGNED'].includes(podStatus)&&httpsImage&&deliveredAtValid;
  return {ok:true,environment:'sandbox',identityVerified:true,status,podStatus,podObjectPresent:!!p&&typeof p==='object',httpsImage,deliveredAtValid,podMetadataVerified,financialReleaseAllowed:false};
 }catch{return fail('transport_or_parse_failure');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const e=process.env;
 const r=await inspectFC596({key:e.LALAMOVE_SANDBOX_API_KEY,secret:e.LALAMOVE_SANDBOX_API_SECRET,phone:e.LALAMOVE_SANDBOX_AUTHORIZED_PHONE,orderId:e.FC596_SANDBOX_ORDER_ID,expectedDigest:e.FC596_EXPECTED_DIGEST});
 console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;
}
