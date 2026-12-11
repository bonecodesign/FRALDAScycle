import {randomBytes} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
const neon='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const build='FC589',initial=7;
export async function syntheticRuntime({token,fetchImpl=fetch,pause=sleep,observe=()=>{}}={}){
 let phase='preflight',owned=null,attempted=false,clean=false,passed=false;
 const report=(check,result)=>observe({check,result});
 const request=(url,o)=>fetchImpl(url,{...o,redirect:'error',signal:AbortSignal.timeout(15000)});
 const headers={authorization:'Bearer '+token,accept:'application/json'};
 async function lookup(){
  const r=await request(neon,{method:'GET',headers});
  if(r.status!==200)throw Error('lookup');
  const f=(await r.json())?.function;
  if(f?.slug!=='lalamovewebhook'||f.invocation_url!==origin+'/'||!f.active_deployment||!f.current_deployment)throw Error('identity');
  return f;
 }
 const stable=(f,id)=>f.active_deployment.id===id&&f.current_deployment.id===id&&f.active_deployment.status==='completed';
 async function deploy(environment){
  const form=new FormData();form.append('environment',JSON.stringify(environment));
  const r=await request(neon+'/deployments',{method:'POST',headers,body:form});
  report('deploy_http',r.status);
  if(!r.ok)throw Error('deploy');
  const id=(await r.json())?.deployment?.id;
  if(!Number.isSafeInteger(id)||id<=initial)throw Error('id');
  return id;
 }
 async function ready(id){
  for(let i=0;i<24;i++){
   const f=await lookup();
   if(stable(f,id))return;
   if(f.current_deployment.id!==id||f.current_deployment.status==='failed')throw Error('unexpected_deployment');
   await pause(5000);
  }
  throw Error('rollout');
 }
 async function probe(method,path,status,reason,mode,body){
  const r=await request(origin+path,{method,cache:'no-store',...(body===undefined?{}:{body,headers:{'content-type':'application/json'}})});
  let actual;try{actual=(await r.json())?.reason;}catch{}
  const b=r.headers.get('x-fc-build')===build?build:'missing_or_other';
  const m=r.headers.get('x-fc-mode');
  const safeMode=['active','inactive'].includes(m)?m:'missing_or_other';
  const valid=r.status===status&&actual===reason&&b===build&&safeMode===mode;
  observe({check:'probe',method,http:r.status,build:b,mode:safeMode,expectedReason:actual===reason,valid});
  return valid;
 }
 if(typeof token!=='string'||token.length<20||!/^[\x21-\x7e]+$/.test(token))return {ok:false,phase:'guard',cleanup:'not_needed'};
 try{
  const f=await lookup();
  if(!stable(f,initial)||!await probe('GET','/health',200,'inactive','inactive')||!await probe('POST','/fc-lalamove-v3',503,'sandbox_inactive','inactive'))throw Error('initial');
  phase='activate';
  // Ephemeral random fixtures, never real Lalamove credentials, never logged.
  const key='pk_test'+randomBytes(32).toString('hex'),secret='sk_test'+randomBytes(32).toString('hex');
  attempted=true;
  owned=await deploy({FC_WEBHOOK_MODE:'active',LALAMOVE_SANDBOX_API_KEY:key,LALAMOVE_SANDBOX_API_SECRET:secret});
  await ready(owned);await pause(65000);
  phase='active_probe';
  const results=[];
  for(let i=0;i<3;i++){
   results.push(await probe('GET','/health',200,'configured_not_external_proof','active'));
   results.push(await probe('POST','/fc-lalamove-v3',200,'connection_check','active'));
  }
  results.push(await probe('POST','/fc-lalamove-v3',401,'authentication_rejected','active',JSON.stringify({apiKey:key,timestamp:Math.floor(Date.now()/1000),signature:'0'.repeat(64),data:{order:{orderId:'FC590_INVALID_ONLY',status:'COMPLETED'}}})));
  passed=results.every(Boolean);
 }catch{report('failure_phase',phase);}
 finally{
  if(owned!==null){
   try{
    const f=await lookup();
    if(f.current_deployment.id!==owned)throw Error('ownership');
    const rollback=await deploy({FC_WEBHOOK_MODE:'inactive',LALAMOVE_SANDBOX_API_KEY:'',LALAMOVE_SANDBOX_API_SECRET:''});
    if(rollback<=owned)throw Error('rollback_id');
    await ready(rollback);await pause(65000);
    clean=await probe('GET','/health',200,'inactive','inactive')&&await probe('POST','/fc-lalamove-v3',503,'sandbox_inactive','inactive');
   }catch{report('cleanup','requires_inspection');}
  }
 }
 return {ok:passed&&clean,phase,cleanup:clean?'confirmed':attempted?'requires_inspection':'not_needed',syntheticOnly:true,registrationAttempted:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const e=process.env;
 if(e.GITHUB_REPOSITORY!=='bonecodesign/FRALDAScycle'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_ACTOR!=='bonecodesign'||e.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1')process.exit(1);
 const r=await syntheticRuntime({token:e.FC585_NEON_LAB_API_KEY,observe:s=>console.log(JSON.stringify(s))});
 console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;
}
