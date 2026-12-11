import {createHmac,randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const api='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const path='/fc-lalamove-v3',initial=16;
export async function registerWebhook({token,key,secret,fetchImpl=fetch,pause=sleep,now=Date.now,observe=()=>{}}={}){
 let phase='guard',deployment=null,attempted=false,registrationAttempted=false;
 const result=(ok,reason)=>({ok,reason,phase,deployment,attempted,sandboxOnly:true,registrationAttempted});
 if(typeof token!=='string'||token.length<20||!/^[\x21-\x7e]+$/.test(token))return result(false,'guard_rejected');
 if(typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||key.includes(':')||typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret))return result(false,'guard_rejected');
 const request=(url,o)=>fetchImpl(url,{...o,redirect:'error',signal:AbortSignal.timeout(15000)});
 const headers={authorization:'Bearer '+token,accept:'application/json'};
 async function lookup(){
  const r=await request(api,{method:'GET',headers});
  if(r.status!==200)throw Error('lookup');
  const f=(await r.json())?.function;
  if(f?.slug!=='lalamovewebhook'||f.invocation_url!==origin+'/'||!f.current_deployment||!f.active_deployment)throw Error('identity');
  return f;
 }
 const stable=(f,id)=>f.current_deployment.id===id&&f.active_deployment.id===id&&f.current_deployment.status==='completed'&&f.active_deployment.status==='completed';
 async function probe(method,route,body){
  const r=await request(origin+route,{method,cache:'no-store',...(body===undefined?{}:{body,headers:{'content-type':'application/json'}})});
  let reason;try{reason=(await r.json())?.reason;}catch{}
  const mode=r.headers.get('x-fc-mode'),build=r.headers.get('x-fc-build');
  const safeReasons=['inactive','sandbox_inactive','configured_not_external_proof','connection_check','authentication_rejected','received_for_reconciliation','retry_required','invalid_body','unsupported_signed_data'];
  const safe={http:r.status,build:build==='FC591'?'FC591':'other',mode:['active','inactive'].includes(mode)?mode:'other',reason:safeReasons.includes(reason)?reason:'other'};
  observe({phase,method,...safe});return safe;
 }
 const valid=(p,mode,http,reason)=>p.build==='FC591'&&p.mode===mode&&p.http===http&&p.reason===reason;
 const handshake=()=>probe('POST',path);
 try{
  phase='preflight';
  if(!stable(await lookup(),initial)||!valid(await probe('GET','/health'),'inactive',200,'inactive')||!valid(await handshake(),'inactive',503,'sandbox_inactive'))return result(false,'initial_state_rejected');
  phase='deploy_controlled';
  const form=new FormData();form.append('environment',JSON.stringify({FC_WEBHOOK_MODE:'controlled',LALAMOVE_SANDBOX_API_KEY:key,LALAMOVE_SANDBOX_API_SECRET:secret}));
  attempted=true;
  const res=await request(api+'/deployments',{method:'POST',headers,body:form});
  if(!res.ok)return result(false,'deployment_rejected');
  const id=(await res.json())?.deployment?.id;
  if(!Number.isSafeInteger(id)||id<=initial)return result(false,'deployment_uncertain');
  deployment=id;
  let ready=false;
  for(let i=0;i<24;i++){
   const f=await lookup();if(stable(f,id)){ready=true;break;}
   if(f.current_deployment.id!==id||f.current_deployment.status==='failed')return result(false,'unexpected_deployment');
   await pause(5000);
  }
  if(!ready)return result(false,'deployment_not_ready');
  phase='settling';
  // The control-plane completed state is not proof of data-plane convergence.
  // Never send a signed event while old inactive instances are still observed.
  await pause(120000);
  phase='waiting_for_lease';
  observe({phase,deployment:id,sandboxOnly:true});
  const end=now()+240000;
  let consecutive=0;
  while(now()<end){
   const p=await handshake(),h=await probe('GET','/health');
   const postActive=valid(p,'active',200,'connection_check'),getActive=valid(h,'active',200,'configured_not_external_proof');
   if(!(postActive||valid(p,'inactive',503,'sandbox_inactive'))||!(getActive||valid(h,'inactive',200,'inactive')))return result(false,'readiness_probe_invalid');
   consecutive=postActive&&getActive?consecutive+1:0;
   observe({phase:'readiness',consecutive});
   if(consecutive===4)break;
   await pause(3000);
  }
  if(consecutive!==4)return result(false,'stable_lease_not_observed');
  phase='registration';
  if(!stable(await lookup(),id)||!valid(await probe('GET','/health'),'active',200,'configured_not_external_proof'))return result(false,'active_guard');
  const payload=JSON.stringify({data:{url:origin+path}}),t=String(now());
  const signature=createHmac('sha256',secret).update([t,'PATCH','/v3/webhook','',payload].join('\r\n')).digest('hex');
  registrationAttempted=true;
  const registered=await request('https://rest.sandbox.lalamove.com/v3/webhook',{method:'PATCH',headers:{authorization:'hmac '+key+':'+t+':'+signature,market:'BR','request-id':randomUUID(),'content-type':'application/json'},body:payload});
  let returned;try{returned=(await registered.json())?.data?.url;}catch{}
  const confirmed=registered.status===200&&returned===origin+path;
  observe({phase:'registration_result',http:registered.status,confirmed});
  if(!confirmed)return result(false,'registration_unconfirmed_no_retry');
  phase='waiting_for_expiry';
  const deadline=now()+300000;
  let closed=0;
  while(now()<deadline){
   const p=await handshake();
   if(valid(p,'inactive',503,'sandbox_inactive')){closed++;if(closed===3){if(!stable(await lookup(),id))return result(false,'deployment_changed');return result(true,'registration_confirmed_and_lease_expired');}}
   else if(valid(p,'active',200,'connection_check')){if(closed)return result(false,'reopened_after_close');}
   else return result(false,'expiry_probe_invalid');
   await pause(3000);
  }
  return result(false,'expiry_not_observed');
 }catch{return result(false,'operation_uncertain_no_retry');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const e=process.env;
 if(e.GITHUB_REPOSITORY!=='bonecodesign/FRALDAScycle'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_ACTOR!=='bonecodesign'||e.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1')process.exit(1);
 const r=await registerWebhook({token:e.FC585_NEON_LAB_API_KEY,key:e.LALAMOVE_SANDBOX_API_KEY,secret:e.LALAMOVE_SANDBOX_API_SECRET,observe:o=>console.log(JSON.stringify(o))});
 console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;
}
