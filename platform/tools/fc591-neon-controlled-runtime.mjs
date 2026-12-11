import {createLabHandler} from './fc583-neon-webhook-lab.mjs';

const host='ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech';
const path='/fc-lalamove-v3';
const gate="singleton=true AND enabled_until>statement_timestamp() AND enabled_until<=statement_timestamp()+interval '10 minutes'";
const gateSql="SELECT EXISTS(SELECT 1 FROM fc_webhook_private.runtime_control WHERE "+gate+") AS enabled";
const receiptSql="WITH permitted AS MATERIALIZED (SELECT 1 FROM fc_webhook_private.runtime_control WHERE "+gate+"), inserted AS (INSERT INTO fc_webhook_private.receipt(signed_digest,raw_digest,order_digest) SELECT $1,$2,$3 FROM permitted ON CONFLICT(signed_digest) DO NOTHING RETURNING signed_digest) SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM permitted) THEN 'inactive' WHEN EXISTS(SELECT 1 FROM inserted) THEN 'inserted' ELSE 'duplicate' END AS state";

export function createLeaseTransport(connectionString,fetchImpl=fetch){
 let u;try{u=new URL(connectionString);}catch{throw Error('lab_connection_required');}
 if(u.protocol!=='postgresql:'||u.hostname!==host||u.pathname!=='/fc_webhook_lab'||u.username!=='fc_webhook_receiver'||!u.password||u.port&&u.port!=='5432')throw Error('lab_connection_rejected');
 async function sql(query,params){
  const r=await fetchImpl('https://'+host+'/sql',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:{'content-type':'application/json','Neon-Connection-String':connectionString},body:JSON.stringify({query,params})});
  if(!r.ok)throw Error('lab_sql_failed');
  const d=await r.json();
  if(d.rowCount!==1||!Array.isArray(d.rows)||d.rows.length!==1)throw Error('lab_result_invalid');
  return d.rows[0];
 }
 return {
  gate:async()=>{const row=await sql(gateSql,[]);return row.enabled===true;},
  store:async({signedDigest,rawDigest,orderDigest})=>{
   if(![signedDigest,rawDigest,orderDigest].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))throw Error('digest_invalid');
   const row=await sql(receiptSql,[signedDigest,rawDigest,orderDigest]);
   if(!['inserted','duplicate'].includes(row.state))throw Error('lease_closed');
   return row.state;
  }
 };
}
export function createControlledHandler({mode,key,secret,transport,now=Date.now}={}){
 const inactive=createLabHandler({mode:'inactive'});
 const configured=mode==='controlled'&&typeof key==='string'&&/^pk_test[\x21-\x7e]+$/.test(key)&&!key.includes(':')&&typeof secret==='string'&&/^sk_test[\x21-\x7e]+$/.test(secret)&&typeof transport?.gate==='function'&&typeof transport?.store==='function';
 const active=configured?createLabHandler({mode:'active',key,secret,store:transport.store,now}):inactive;
 return async request=>{
  const u=new URL(request.url);
  let permitted=false;
  if(configured&&!u.search&&((u.pathname==='/health'&&request.method==='GET')||(u.pathname===path&&request.method==='POST'))){
   try{permitted=await transport.gate()===true;}catch{}
  }
  const r=await (permitted?active:inactive)(request);
  const headers=new Headers(r.headers);headers.set('x-fc-build','FC591');
  return new Response(r.body,{status:r.status,headers});
 };
}
let transport;
try{if(process.env.FC_WEBHOOK_MODE==='controlled')transport=createLeaseTransport(process.env.FC_WEBHOOK_LAB_DATABASE_URL);}catch{}
export default Object.freeze({fetch:createControlledHandler({mode:process.env.FC_WEBHOOK_MODE,key:process.env.LALAMOVE_SANDBOX_API_KEY,secret:process.env.LALAMOVE_SANDBOX_API_SECRET,transport})});
