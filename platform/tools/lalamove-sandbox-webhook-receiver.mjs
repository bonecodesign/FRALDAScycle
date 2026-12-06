import {ingestLalamoveSandboxWebhook} from './lalamove-webhook-inbox-lab.mjs';

const MAX_BYTES=65536;
const reply=(status,reason)=>new Response(JSON.stringify({reason}),{
 status,headers:{'content-type':'application/json','cache-control':'no-store'}
});

// Request/Response adapter for local homologation only. No listening server,
// edge deployment, public URL or credentials. db.query must commit before
// resolving and enforce a bounded statement timeout in the future deployment.
export function createLalamoveSandboxReceiver({db,key,secret,path,now=Date.now}={}){
 if(typeof db?.query!=='function'||typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||
  typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret)||
  typeof path!=='string'||!/^\/[A-Za-z0-9/_-]{1,200}$/.test(path)||typeof now!=='function')
  throw Error('sandbox_configuration_required');
 return async function receive(request){
  const url=new URL(request.url);
  if(url.pathname!==path||url.search)return reply(404,'not_found');
  if(request.method!=='POST')return reply(405,'method_not_allowed');
  if(request.headers.has('content-encoding')&&request.headers.get('content-encoding')!=='identity')
   return reply(415,'encoding_not_supported');
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))
   return reply(413,'body_limit');
  let body;
  try{
   const chunks=[];let total=0;
   if(request.body){
    const reader=request.body.getReader();
    let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('body_timeout')),3000);});
    try{
     for(;;){
      const {value,done}=await Promise.race([reader.read(),deadline]);
      if(done)break;
      total+=value.byteLength;
      if(total>MAX_BYTES){void reader.cancel().catch(()=>{});return reply(413,'body_limit');}
      chunks.push(Buffer.from(value));
     }
    }catch(error){void reader.cancel().catch(()=>{});throw error;}
    finally{clearTimeout(timer);}
   }
   body=Buffer.concat(chunks,total);
  }catch{return reply(400,'invalid_body');}
  if(length!==null&&Number(length)!==body.length)return reply(400,'invalid_length');
  // An empty handshake only proves reachability; it must never touch storage.
  if(body.length===0)return reply(200,'connection_check');
  const outcome=await ingestLalamoveSandboxWebhook({db,key,secret,path,now:now(),rawBody:body});
  if(outcome.decision==='authentication_rejected')return reply(401,'authentication_rejected');
  if(outcome.retry)return reply(503,'retry_required');
  if(['reconciliation_required','duplicate','unsigned_envelope_changed'].includes(outcome.decision))
   return reply(200,'received');
  return reply(422,'review_required');
 };
}
