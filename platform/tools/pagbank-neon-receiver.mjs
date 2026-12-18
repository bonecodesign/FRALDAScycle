import {createHash,createPublicKey} from 'node:crypto';
import {verifyPagBankSignature} from './pagbank-sandbox-signature.mjs';
const hosts=new Set(['ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech','ep-round-hat-be9qj4p4-pooler.c-9.us-east-2.aws.neon.tech']);
const callback='/fc-pagbank-chargeback';
const idPattern=/^CBKS_[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;
const refPattern=/^fc-pagbank-chargeback-[0-9]{1,32}$/;
const digestPattern=/^[a-f0-9]{64}$/;
export function parseWebhookKey(value){
 if(typeof value!=='string'||value.length>1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('key_format');
 const bytes=Buffer.from(value,'base64');
 if(bytes.toString('base64')!==value)throw Error('key_encoding');
 const key=createPublicKey({key:bytes,format:'der',type:'spki'});
 if(key.asymmetricKeyType!=='ec'||!key.export({type:'spki',format:'der'}).equals(bytes))throw Error('key_type');
 return key.export({type:'spki',format:'pem'});
}
export function createReceiptStore(connectionString,fetchImpl=fetch){
 const u=new URL(connectionString);
 if(u.protocol!=='postgresql:'||!hosts.has(u.hostname)||u.pathname!=='/fc_webhook_lab'||u.username!=='fc_pagbank_ingest'||!u.password||(u.port&&u.port!=='5432')||!['require','verify-full','verify-ca'].includes(u.searchParams.get('sslmode')))throw Error('database_scope');
 return async ({digest,id,reference})=>{
  if(!digestPattern.test(digest)||!idPattern.test(id)||!(reference===null||refPattern.test(reference)))throw Error('invalid_receipt');
  const res=await fetchImpl('https://'+u.hostname+'/sql',{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{'content-type':'application/json','Neon-Connection-String':connectionString},body:JSON.stringify({query:'INSERT INTO fc_pagbank_private.receipt(digest,chargeback_id,reference_id) VALUES($1,$2,$3) ON CONFLICT(digest) DO NOTHING RETURNING digest',params:[digest,id,reference]})});
  if(!res.ok)throw Error('database_failed');
  const data=await res.json();
  if(![0,1].includes(data.rowCount)||!Array.isArray(data.rows)||data.rows.length!==data.rowCount)throw Error('database_result');
 };
}
// Only inspect documented chargeback objects and bounded, named envelope fields.
// A signed CBKS candidate without a reference is quarantined (NULL reference).
// It is not a correlated proof until an independent PagBank GET binds the order.
export function extractChargeback(event){
 const containers=['data','payload','resource','chargeback','notification','object','content','body','event'];
 const fields=['id','chargeback_id','resource_id','reference_id','transaction','type','event_type','event','notification_type','links',...containers];
 const nodes=[];const queue=[{value:event,path:'root',depth:0}];
 while(queue.length&&nodes.length<24){
  const {value,path,depth}=queue.shift();
  if(!value||typeof value!=='object'||Array.isArray(value))continue;
  nodes.push({value,path});if(depth>=2)continue;
  for(const field of containers){const v=value[field];if(v&&typeof v==='object'&&!Array.isArray(v))queue.push({value:v,path:path+'.'+field,depth:depth+1});}
 }
 const shape=nodes.map(({value,path})=>({path,fields:[...new Set(fields)].filter(f=>Object.hasOwn(value,f))}));
 const candidates=new Map();let foreign=false;
 for(const {value} of nodes){
  const reference=value.transaction?.reference_id??value.reference_id;
  if(reference!=null&&(typeof reference!=='string'||!refPattern.test(reference)))foreign=true;
  for(const v of [value.id,value.chargeback_id,value.resource_id]){
   if(typeof v==='string'&&idPattern.test(v)){
    if(!candidates.has(v))candidates.set(v,new Set());
    if(typeof reference==='string'&&refPattern.test(reference))candidates.get(v).add(reference);
   }
  }
 }
 if(foreign||candidates.size!==1)return {kind:'rejected',shape,candidateCount:candidates.size,foreignReference:foreign};
 const [id,refs]=[...candidates][0];
 if(refs.size>1)return {kind:'rejected',shape,candidateCount:1,foreignReference:true};
 const reference=[...refs][0]??null;
 return {kind:reference===null?'candidate':'correlated',id,reference};
}

export function createHandler({key,store,until,now=Date.now,audit=()=>{}}={}){
 const active=()=>typeof key==='string'&&typeof store==='function'&&Number.isSafeInteger(until)&&now()<until&&until-now()<=30*60*1000;
 const reply=(status)=>new Response(null,{status,headers:{'cache-control':'no-store','x-fc-mode':active()?'active':'inactive','x-fc-build':'pagbank-sandbox-receiver-v2'}});
 return async request=>{
  const u=new URL(request.url);
  if(u.search)return reply(404);
  if(u.pathname==='/health'&&request.method==='GET')return reply(200);
  if(u.pathname!==callback)return reply(404);
  if(request.method!=='POST')return reply(405);
  const record=(stage,status,details={})=>{try{audit({stage,status,...details})}catch{}return reply(status)};
  if(!active())return record('inactive',503);
  if(request.headers.has('content-encoding')&&request.headers.get('content-encoding')!=='identity')return reply(415);
  const sig=request.headers.get('x-payload-signature');
  if(!sig||sig.length>2048||!request.body)return record('signature_missing_or_invalid_header',401);
  const signatures=sig.split(',').map(x=>x.trim());
  if(signatures.length>4)return record('signature_count_rejected',401);
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>65536))return reply(413);
  const reader=request.body.getReader();let timer;const chunks=[];let size=0;
  try{
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),3000)});
   for(;;){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;size+=value.byteLength;if(size>65536){void reader.cancel().catch(()=>{});return reply(413)}chunks.push(Buffer.from(value))}
  }catch{void reader.cancel().catch(()=>{});return reply(400)}finally{clearTimeout(timer)}
  if(length!==null&&Number(length)!==size)return reply(400);
  const raw=Buffer.concat(chunks,size);
  if(!signatures.some(s=>verifyPagBankSignature(raw,s,key)))return record('signature_not_verified',401,{signatureCount:signatures.length});
  let event;try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return record('authenticated_invalid_json',422)}
  const extracted=extractChargeback(event);
  if(extracted.kind==='rejected')return record('authenticated_shape_rejected',422,{shape:extracted.shape,candidateCount:extracted.candidateCount,foreignReference:extracted.foreignReference});
  const {id,reference}=extracted;
  if(!active())return record('window_expired',503);
  try{await store({digest:createHash('sha256').update(raw).digest('hex'),id,reference});return record(reference===null?'candidate_committed_pending_correlation':'receipt_committed',204)}catch{return record('authenticated_store_failed',503)}
 };
}
let key,store;try{key=parseWebhookKey(process.env.FC_PAGBANK_WEBHOOK_PUBLIC_KEY)}catch{}
try{store=createReceiptStore(process.env.FC_PAGBANK_RECEIPT_DATABASE_URL)}catch{}
export default Object.freeze({fetch:createHandler({key,store,until:Number(process.env.FC_PAGBANK_ACTIVE_UNTIL),audit:entry=>console.log(JSON.stringify(entry))})});
