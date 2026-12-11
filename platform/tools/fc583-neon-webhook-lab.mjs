import {createHmac} from 'node:crypto';
import {verifyLalamoveSandboxWebhook} from './lalamove-sandbox-webhook-verifier.mjs';

const callbackPath='/fc-lalamove-v3';
const labHost='ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech';
const MAX_BYTES=65536;
const build='FC589';

export function createLabReceiptStore(connectionString,fetchImpl=fetch){
 let u;
 try{u=new URL(connectionString);}catch{throw Error('lab_connection_required');}
 if(u.protocol!=='postgresql:'||u.hostname!==labHost||u.pathname!=='/fc_webhook_lab'||u.username!=='fc_webhook_receiver'||!u.password||u.port&&u.port!=='5432')throw Error('lab_connection_rejected');
 return async ({signedDigest,rawDigest,orderDigest})=>{
  if(![signedDigest,rawDigest,orderDigest].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))throw Error('digest_invalid');
  const res=await fetchImpl('https://'+labHost+'/sql',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
   headers:{'content-type':'application/json','Neon-Connection-String':connectionString},
   body:JSON.stringify({query:'INSERT INTO fc_webhook_private.receipt(signed_digest,raw_digest,order_digest) VALUES($1,$2,$3) ON CONFLICT (signed_digest) DO NOTHING RETURNING signed_digest',params:[signedDigest,rawDigest,orderDigest]})
  });
  if(!res.ok)throw Error('receipt_not_committed');
  const data=await res.json();
  if(data.rowCount!==0&&data.rowCount!==1)throw Error('receipt_not_confirmed');
  return data.rowCount===1?'inserted':'duplicate';
 };
}
async function boundedBody(request){
 if(request.headers.has('content-encoding')&&request.headers.get('content-encoding')!=='identity')throw Error('encoding');
 const length=request.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))throw Error('size');
 if(!request.body)return Buffer.alloc(0);
 const reader=request.body.getReader(),chunks=[];
 let total=0,timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),3000);});
 try{
  for(;;){
   const {value,done}=await Promise.race([reader.read(),deadline]);
   if(done)break;
   total+=value.byteLength;
   if(total>MAX_BYTES)throw Error('size');
   chunks.push(Buffer.from(value));
  }
  if(length!==null&&Number(length)!==total)throw Error('length');
  return Buffer.concat(chunks,total);
 }catch(e){void reader.cancel().catch(()=>{});throw e;}
 finally{clearTimeout(timer);}
}
export function createLabHandler({mode,key,secret,store,now=Date.now}={}){
 const active=mode==='active'&&typeof key==='string'&&/^pk_test[\x21-\x7e]+$/.test(key)&&!key.includes(':')&&typeof secret==='string'&&/^sk_test[\x21-\x7e]+$/.test(secret)&&typeof store==='function';
 const state=active?'active':'inactive';
 const respond=(status,reason)=>new Response(JSON.stringify({reason}),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-fc-build':build,'x-fc-mode':state}});
 return async request=>{
  const u=new URL(request.url);
  if(u.search)return respond(404,'not_found');
  if(u.pathname==='/health'&&request.method==='GET')return respond(200,active?'configured_not_external_proof':'inactive');
  if(u.pathname!==callbackPath)return respond(404,'not_found');
  if(request.method!=='POST')return respond(405,'method_not_allowed');
  // Default closed: do not consume any event body or acknowledge a handshake.
  if(!active)return respond(503,'sandbox_inactive');
  let raw;
  try{raw=await boundedBody(request);}catch{return respond(400,'invalid_body');}
  if(!raw.length)return respond(200,'connection_check');
  const proof=verifyLalamoveSandboxWebhook({rawBody:raw,key,secret,path:callbackPath,now:now()});
  if(!proof.ok)return respond(401,'authentication_rejected');
  const orderId=JSON.parse(raw.toString('utf8'))?.data?.order?.orderId;
  if(typeof orderId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(orderId))return respond(422,'unsupported_signed_data');
  try{
   const orderDigest=createHmac('sha256',secret).update('fc583-order:'+orderId).digest('hex');
   const state=await store({signedDigest:proof.signedDataDigest,rawDigest:proof.rawBodyDigest,orderDigest});
   if(!['inserted','duplicate'].includes(state))return respond(503,'retry_required');
   return respond(200,'received_for_reconciliation');
  }catch{return respond(503,'retry_required');}
 };
}
let store;
try{if(process.env.FC_WEBHOOK_MODE==='active')store=createLabReceiptStore(process.env.FC_WEBHOOK_LAB_DATABASE_URL);}catch{}
const handler=createLabHandler({mode:process.env.FC_WEBHOOK_MODE,key:process.env.LALAMOVE_SANDBOX_API_KEY,secret:process.env.LALAMOVE_SANDBOX_API_SECRET,store});
// Neon Functions require a default export with a fetch(Request) method.
export default Object.freeze({fetch:handler});
