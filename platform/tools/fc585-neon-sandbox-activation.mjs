import {createHmac,randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const neon='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const path='/fc-lalamove-v3',callback=origin+path;
const lala='https://rest.sandbox.lalamove.com/v3/webhook';
const project='sparkling-recipe-71051335';
const confirmation='FC588_ATIVAR_WEBHOOK_SANDBOX';
const tokenOk=v=>typeof v==='string'&&v.length>=20&&/^[\x21-\x7e]+$/.test(v);

export async function activateSandboxWebhook({approval,key,secret,neonToken,fetchImpl=fetch,now=Date.now,pause=sleep,observe=()=>{}}={}){
 let phase='preflight',deployed=false,registrationAttempted=false;
 const result=(ok,reason)=>({ok,reason,phase,environment:'sandbox',syntheticOnly:true,financialReleaseAllowed:false,registrationAttempted});
 if(approval!==confirmation||!tokenOk(neonToken)||typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||key.includes(':')||typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret))return result(false,'guard_rejected');
 const request=(url,opts)=>fetchImpl(url,{...opts,redirect:'error',signal:AbortSignal.timeout(20000)});
 const headers={authorization:'Bearer '+neonToken,accept:'application/json'};
 const json=async r=>{try{return await r.json();}catch{return null;}};
 async function getFunction(){
  const r=await request(neon,{method:'GET',headers});
  if(r.status!==200)throw Error('function_lookup_'+r.status);
  const raw=await json(r),d=raw?.function;
  if(d?.slug!=='lalamovewebhook'||d.invocation_url!==origin+'/'||!d.active_deployment)throw Error('wrong_function');
  return d;
 }
 async function probe(method,route,expected,reason,body){
  const r=await request(origin+route,{method,...(body===undefined?{}:{body,headers:{'content-type':'application/json'}})});
  return r.status===expected&&(await json(r))?.reason===reason;
 }
 try{
  const f=await getFunction();
  // Never deploy over an unexpected or pending version. Any ambiguous result requires inspection.
  if(f.active_deployment.id!==4||f.active_deployment.status!=='completed'||f.current_deployment?.id!==4||
    !await probe('GET','/health',200,'inactive'))return result(false,'unexpected_initial_deployment');
  phase='deploy';
  const form=new FormData();
  form.append('environment',JSON.stringify({FC_WEBHOOK_MODE:'active',LALAMOVE_SANDBOX_API_KEY:key,LALAMOVE_SANDBOX_API_SECRET:secret}));
  const response=await request(neon+'/deployments',{method:'POST',headers,body:form});
  if(!response.ok)return result(false,'deployment_rejected');
  deployed=true;
  const raw=await json(response),d=raw?.deployment,id=d?.id;
  if(!Number.isSafeInteger(id)||id<=4)return result(false,'deployment_identity_uncertain');
  let ready=false;
  for(let i=0;i<18;i++){
   const g=await getFunction();
   if(g.current_deployment?.id===id&&g.current_deployment.status==='failed')return result(false,'deployment_failed');
   if(g.active_deployment.id===id&&g.active_deployment.status==='completed'&&await probe('GET','/health',200,'configured_not_external_proof')){ready=true;break;}
   await pause(5000);
  }
  if(!ready)return result(false,'deployment_not_confirmed');
  // Allow the documented rollout overlap before relying on active mode.
  await pause(65000);
  phase='synthetic_receipt';
  if(!await probe('GET','/health',200,'configured_not_external_proof'))return result(false,'active_health_failed');
  // Lalamove documents an initial request without a body. Do not manufacture an empty JSON entity.
  const handshake=await request(callback,{method:'POST'});
  const handshakeReason=(await json(handshake))?.reason;
  observe(JSON.stringify({check:'handshake',http:handshake.status,reason:['connection_check','invalid_body','sandbox_inactive','authentication_rejected','not_found','method_not_allowed'].includes(handshakeReason)?handshakeReason:'unrecognized'}));
  if(handshake.status!==200||handshakeReason!=='connection_check')return result(false,'handshake_failed');
  const timestamp=Math.floor(now()/1000),data={order:{orderId:'FC585_SYNTHETIC_RECEIPT',status:'COMPLETED'}};
  if(!Number.isSafeInteger(timestamp)||timestamp<=0)return result(false,'clock_invalid');
  const signature=createHmac('sha256',secret).update([String(timestamp),'POST',path,'',JSON.stringify(data)].join('\r\n')).digest('hex');
  const envelope={apiKey:key,timestamp,signature,data,eventType:'FC585_SYNTHETIC_ONLY'};
  const body=JSON.stringify(envelope);
  if(!await probe('POST',path,401,'authentication_rejected',JSON.stringify({...envelope,signature:'0'.repeat(64)})))return result(false,'invalid_signature_not_rejected');
  if(!await probe('POST',path,200,'received_for_reconciliation',body))return result(false,'synthetic_persistence_failed');
  if(!await probe('POST',path,200,'received_for_reconciliation',body))return result(false,'synthetic_duplicate_failed');
  observe('FC585_SYNTHETIC_ACK_AND_REPLAY_CONFIRMED');
  phase='registration';
  const payload=JSON.stringify({data:{url:callback}}),t=String(now());
  const hmac=createHmac('sha256',secret).update([t,'PATCH','/v3/webhook','',payload].join('\r\n')).digest('hex');
  registrationAttempted=true;
  const r=await request(lala,{method:'PATCH',headers:{authorization:'hmac '+key+':'+t+':'+hmac,market:'BR','request-id':randomUUID(),'content-type':'application/json'},body:payload});
  if(r.status!==200||(await json(r))?.data?.url!==callback)return result(false,'registration_unconfirmed_no_retry');
  phase='complete';
  return result(true,'webhook_registered_synthetic_only');
 }catch{return result(false,registrationAttempted?'registration_uncertain_no_retry':deployed?'deployment_or_probe_uncertain':'preflight_or_deploy_uncertain');}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const e=process.env;
 if(e.GITHUB_REPOSITORY!=='bonecodesign/FRALDAScycle'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_ACTOR!=='bonecodesign'||e.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'){
  console.error('FC588_EXECUTION_GUARD_REJECTED');process.exit(1);
 }
 const r=await activateSandboxWebhook({approval:e.FC585_APPROVAL,key:e.LALAMOVE_SANDBOX_API_KEY,secret:e.LALAMOVE_SANDBOX_API_SECRET,neonToken:e.FC585_NEON_LAB_API_KEY,observe:s=>console.log(s)});
 console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;
}
