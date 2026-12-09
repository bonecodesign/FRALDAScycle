import {createHmac,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,realpath,open} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createLalamoveClient} from '../apps/api/lalamove-client.js';

const origin='https://rest.sandbox.lalamove.com',orders=origin+'/v3/orders',quotes=origin+'/v3/quotations';
const confirmation='FC578_ONE_SANDBOX_ORDER_CANCEL';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const stops=[{address:'Praça da Liberdade, Belo Horizonte, MG, Brasil',coordinates:{lat:-19.9319,lng:-43.9375}},{address:'Praça Sete de Setembro, Belo Horizonte, MG, Brasil',coordinates:{lat:-19.9191,lng:-43.9386}}];

// Dedicated persistent local directory, outside checkout, owned by the operator.
// Exclusive append-only files. Even a partial intent blocks all further POSTs.
export async function createPrivateFileJournal(directory){
 if(typeof directory!=='string'||!directory||!process.getuid)throw Error('private_directory_required');
 const dir=resolve(directory),stat=await lstat(dir);
 const checkout=resolve(fileURLToPath(new URL('../../',import.meta.url)));
 if(dir===checkout||dir.startsWith(checkout+sep))throw Error('journal_inside_checkout');
 if(!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o077)!==0||await realpath(dir)!==dir)throw Error('private_directory_rejected');
 const intent=join(dir,'fc578-intent.json'),binding=join(dir,'fc578-binding.json'),terminal=join(dir,'fc578-terminal.json');
 async function exists(path){try{await lstat(path);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
 async function append(path,data){
  const f=await open(path,'wx',0o600);
  try{await f.writeFile(JSON.stringify(data)+'\n');await f.sync();}finally{await f.close();}
  const d=await open(dir,constants.O_RDONLY|constants.O_DIRECTORY);
  try{await d.sync();}finally{await d.close();}
 }
 return Object.freeze({
  async inspect(){return {state:await exists(intent)||await exists(binding)||await exists(terminal)?'used':'empty'};},
  async reserve(record){if(!id(record.runId)||!id(record.quotationId)||!id(record.requestId))throw Error('bad_intent');await append(intent,record);return {state:'creation_uncertain'};},
  async bindOrder(record){if(!id(record.requestId)||!id(record.orderId)||!await exists(intent))throw Error('bad_binding');await append(binding,record);return {state:'order_bound'};},
  async recordTerminal(record){if(!id(record.orderId)||record.status!=='CANCELED'||!await exists(binding))throw Error('bad_terminal');await append(terminal,record);return {state:'terminal'};}
 });
}

export async function runOneSandboxCancellation({approval,key,secret,phone,journal,fetchImpl=fetch,now=Date.now,runId=randomUUID()}={}){
 const result=(ok,reason,extra={})=>({ok,reason,environment:'sandbox',financialReleaseAllowed:false,...extra});
 if(approval!==confirmation||typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||key.includes(':')||typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret)||typeof phone!=='string'||!/^\+55[1-9]\d9\d{8}$/.test(phone)||!id(runId)||!['inspect','reserve','bindOrder','recordTerminal'].every(k=>typeof journal?.[k]==='function'))return result(false,'guard_rejected');
 let attempted=false,committed=false,bound=null,quotationId=null,calls=0;
 try{
  if((await journal.inspect()).state!=='empty')return result(false,'slot_already_used');
  const transport=async(url,opts)=>{
   if(++calls>5)throw Error('call_limit');
   const send=()=>fetchImpl(url,{...opts,redirect:'error'});
   if(url===quotes&&opts.method==='POST'&&!attempted&&!quotationId)return send();
   if(url===orders&&opts.method==='POST'&&!attempted){
    attempted=true;
    const body=JSON.parse(opts.body)?.data,requestId=opts.headers?.['request-id'];
    if(!id(requestId)||!id(quotationId)||body?.quotationId!==quotationId||body?.sender?.phone!==phone||body?.recipients?.length!==1||body.recipients[0]?.phone!==phone||body.isPODEnabled!==true)throw Error('intent_mismatch');
    if((await journal.reserve({runId,quotationId,requestId}))?.state!=='creation_uncertain')throw Error('reservation_unconfirmed');
    committed=true;
    const r=await send();
    if(!r.ok)return r;
    return {ok:r.ok,status:r.status,json:async()=>{
     const body=await r.json(),orderId=body?.data?.orderId;
     if(!id(orderId))throw Error('order_identity_invalid');
     if((await journal.bindOrder({requestId,orderId}))?.state!=='order_bound')throw Error('binding_unconfirmed');
     bound=orderId;
     return body;
    }};
   }
   if(bound&&url===orders+'/'+bound&&['GET','DELETE'].includes(opts.method))return send();
   throw Error('blocked_endpoint');
  };
  const client=createLalamoveClient({key,secret,environment:'sandbox',fetchImpl:transport,now});
  const q=await client.quote({stops,serviceType:'LALAGO'});
  const total=String(q.priceBreakdown?.total??'');
  if(q.serviceType!=='LALAGO'||q.priceBreakdown?.currency!=='BRL'||!/^\d+(?:\.\d{1,2})?$/.test(total)||Number(total)<=0||Number(total)>50||Date.parse(q.expiresAt)<=now())return result(false,'quote_rejected');
  quotationId=q.quotationId;
  const order=await client.placeOrder({quotation:q,sender:{name:'FC TEST SENDER',phone},recipient:{name:'FC TEST RECIPIENT',phone}});
  if(!bound||order.orderId!==bound)throw Error('order_identity_invalid');
  async function request(method){
   const path='/v3/orders/'+bound,t=String(now()),signature=createHmac('sha256',secret).update([t,method,path,'',''].join('\r\n')).digest('hex');
   return transport(origin+path,{method,headers:{authorization:'hmac '+key+':'+t+':'+signature,market:'BR','request-id':randomUUID(),accept:'application/json'},signal:AbortSignal.timeout(10000)});
  }
  async function status(){
   const r=await request('GET');if(r.status!==200)throw Error('detail_unavailable');
   const d=(await r.json())?.data;if(d?.orderId!==bound)throw Error('detail_mismatch');
   return d.status;
  }
  if(await status()!=='ASSIGNING_DRIVER')return result(false,'reconciliation_required');
  if((await request('DELETE')).status!==204)return result(false,'reconciliation_required');
  if(await status()!=='CANCELED')return result(false,'reconciliation_required');
  if((await journal.recordTerminal({orderId:bound,status:'CANCELED'}))?.state!=='terminal')return result(false,'terminal_unconfirmed');
  return result(true,'sandbox_order_canceled',{initial:'ASSIGNING_DRIVER',final:'CANCELED',calls,quoteCeilingCents:5000,podRequested:true});
 }catch{return result(false,committed?'reconciliation_required':attempted?'reservation_unconfirmed_no_send':'preflight_failed');}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const env=process.env;
  // Never use ephemeral GitHub runners or a production process for this journal.
  if(env.FC578_APPROVAL!==confirmation||env.GITHUB_ACTIONS==='true'||env.NODE_ENV==='production'||env.PILOT_BH_ENABLED==='true')throw Error('execution_not_authorized');
  const journal=await createPrivateFileJournal(env.FC578_PRIVATE_JOURNAL_DIR);
  const proof=await runOneSandboxCancellation({approval:env.FC578_APPROVAL,key:env.LALAMOVE_SANDBOX_API_KEY,secret:env.LALAMOVE_SANDBOX_API_SECRET,phone:env.LALAMOVE_SANDBOX_AUTHORIZED_PHONE,journal});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
 }catch{console.error('FC578_PRIVATE_EXECUTION_NOT_COMPLETED');process.exitCode=1;}
}
